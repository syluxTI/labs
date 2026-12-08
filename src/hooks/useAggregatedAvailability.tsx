import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useMemo } from 'react';
import { addDays, format, isBefore, startOfDay } from 'date-fns';
import { isHoliday } from '@/lib/holidays';
import { slotIsoBrazil, slotOverlapsBusy, type BusyRange } from '@/lib/gcalBusy';
import type { Consultant, ConsultingSession, TimeSlot } from './useConsulting';

// Configuração
const MIN_DAYS_AFTER_INSIGHT_360 = 15;
const MAX_SESSIONS_PER_CONSULTANT_PER_DAY = 3;
// Largura da janela de agendamento (dias selecionáveis a partir da âncora).
export const BOOKING_WINDOW_DAYS = 60;

/**
 * Teto da janela de agendamento. Ancorado no MAIOR entre `minDate` e hoje —
 * não na data do diagnóstico — pra não travar clientes que demoraram a agendar.
 * O teto antigo (`minDate + 60`) era preso à conclusão do Insight 360°: quem
 * passava de ~75 dias sem marcar via todos os dias cinza pra sempre, sem
 * nenhuma janela futura. Mantém o buffer de 15 dias pra quem agenda no prazo.
 */
export function computeBookingMaxDate(minDate: Date, now: Date, explicitMax?: Date): Date {
  const today = startOfDay(now);
  const anchor = isBefore(minDate, today) ? today : startOfDay(minDate);
  // Teto explícito (ex.: início do OKR + 2 meses) só vale enquanto ainda deixa
  // janela aberta. Vencido, cai na janela padrão — cliente atrasado ainda
  // precisa conseguir agendar (mesma razão do anchor acima).
  if (explicitMax) {
    const cap = startOfDay(explicitMax);
    if (!isBefore(cap, anchor)) return cap;
  }
  return addDays(anchor, BOOKING_WINDOW_DAYS);
}

// Buffer mínimo (minutos) entre duas reuniões consecutivas do mesmo consultor.
// Aplicado contra sessões agendadas, não contra bloqueios manuais (bloqueio já
// é definido pelo consultor e não precisa de margem extra).
export const SLOT_BUFFER_MINUTES = 30;

// Slots fixos pra entrevista/devolutiva/acompanhamento Vanguard. CORE Imersão
// espelha essa lista em core.compute_host_availability (SQL). CORE Execução
// Guiada terá schedule próprio quando implementada.
export const FIXED_SLOTS: { time: string; endTime: string }[] = [
  { time: '09:30', endTime: '10:30' },
  { time: '11:00', endTime: '12:00' },
  { time: '14:00', endTime: '15:00' },
  { time: '15:30', endTime: '16:30' },
  { time: '17:00', endTime: '18:00' },
  { time: '18:00', endTime: '19:00' },
];

export interface AggregatedTimeSlot extends TimeSlot {
  consultantIds: string[];
}

export interface AggregatedAvailableDate {
  date: Date;
  slots: AggregatedTimeSlot[];
}

// Hook para buscar todos consultores ativos (or a single one when consultantId is provided)
function useConsultants(consultantId?: string) {
  return useQuery({
    queryKey: consultantId ? ['single-consultant', consultantId] : ['all-consultants'],
    queryFn: async (): Promise<Consultant[]> => {
      if (consultantId) {
        // Fetch only the specific consultant
        const { data, error } = await supabase
          .from('profiles')
          .select('id, full_name, email, phone, avatar_url, bio, specialties, is_active')
          .eq('id', consultantId)
          .single();

        if (error) throw error;
        return data ? [data as Consultant] : [];
      }

      // Get all consultant user_ids from shared.user_roles_v2. Visible to
      // clients via "user_roles_v2: authenticated read consultant rows".
      const { data: roles, error: rolesError } = await supabase
        .schema('shared')
        .from('user_roles_v2')
        .select('user_id')
        .eq('role', 'consultant');

      if (rolesError) throw rolesError;

      const userIds = (roles || []).map(r => r.user_id);
      if (userIds.length === 0) return [];

      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, avatar_url, bio, specialties, is_active')
        .in('id', userIds)
        .eq('is_active', true);

      if (error) throw error;

      return ((data || []) as Consultant[]).filter(c =>
        !c.email?.endsWith('.teste@vanguard.com.br') && !c.email?.endsWith('.test@vanguard.com.br')
      );
    },
  });
}

// Hook para buscar sessões existentes de todos consultores
function useAllSessions(consultantIds: string[], startDate: Date, endDate: Date) {
  return useQuery({
    queryKey: ['all-consultant-sessions', consultantIds, format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd')],
    queryFn: async (): Promise<ConsultingSession[]> => {
      if (consultantIds.length === 0) return [];

      const { data, error } = await supabase
        .from('consulting_sessions')
        .select('id, consultant_id, session_date, start_time, end_time, status')
        .in('consultant_id', consultantIds)
        .gte('session_date', format(startDate, 'yyyy-MM-dd'))
        .lte('session_date', format(endDate, 'yyyy-MM-dd'))
        .in('status', ['scheduled', 'confirmed']);

      if (error) throw error;

      return data as ConsultingSession[] || [];
    },
    enabled: consultantIds.length > 0,
  });
}

// Hook para buscar bloqueios de horário criados por consultores/admins.
// Sem filtro de `product` DE PROPÓSITO: disponibilidade é global — bloqueio
// criado em qualquer produto fecha o slot aqui (as agendas é que exibem só
// os bloqueios do próprio produto).
function useAllBlocks(consultantIds: string[], startDate: Date, endDate: Date) {
  return useQuery({
    queryKey: ['all-consultant-blocks', consultantIds, format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd')],
    queryFn: async (): Promise<ConsultantBlockSlim[]> => {
      if (consultantIds.length === 0) return [];

      const client = supabase as any;
      const { data, error } = await client
        .schema('shared')
        .from('consultant_blocked_times')
        .select('consultant_id, block_date, start_time, end_time')
        .in('consultant_id', consultantIds)
        .gte('block_date', format(startDate, 'yyyy-MM-dd'))
        .lte('block_date', format(endDate, 'yyyy-MM-dd'));

      if (error) throw error;
      return (data as ConsultantBlockSlim[]) || [];
    },
    enabled: consultantIds.length > 0,
  });
}

// Hook para buscar overrides de feriado declarados por consultores. Quando um
// consultor marca que trabalha em um feriado, o aggregator passa a oferecer os
// slots dele naquele dia.
function useAllHolidayOverrides(consultantIds: string[], startDate: Date, endDate: Date) {
  return useQuery({
    queryKey: ['all-consultant-holiday-overrides', consultantIds, format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd')],
    queryFn: async (): Promise<Array<{ consultant_id: string; override_date: string }>> => {
      if (consultantIds.length === 0) return [];

      const client = supabase as any;
      const { data, error } = await client
        .from('consultant_holiday_overrides')
        .select('consultant_id, override_date')
        .in('consultant_id', consultantIds)
        .gte('override_date', format(startDate, 'yyyy-MM-dd'))
        .lte('override_date', format(endDate, 'yyyy-MM-dd'));

      if (error) throw error;
      return (data as Array<{ consultant_id: string; override_date: string }>) || [];
    },
    enabled: consultantIds.length > 0,
  });
}

// Hook para buscar eventos internos do cronograma do consultor (team='consultant')
// como bloqueios implícitos da agenda do cliente. Usa RPC SECURITY DEFINER
// para não expor título/descrição do evento ao cliente.
function useAllInternalEvents(consultantIds: string[], startDate: Date, endDate: Date) {
  return useQuery({
    queryKey: ['all-consultant-internal-events', consultantIds, format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd')],
    queryFn: async (): Promise<ConsultantBlockSlim[]> => {
      if (consultantIds.length === 0) return [];

      const client = supabase as any;
      const { data, error } = await client.rpc('get_consultant_internal_busy_times', {
        p_consultant_ids: consultantIds,
        p_date_from: format(startDate, 'yyyy-MM-dd'),
        p_date_to: format(endDate, 'yyyy-MM-dd'),
      });

      if (error) throw error;
      return (data as ConsultantBlockSlim[]) || [];
    },
    enabled: consultantIds.length > 0,
  });
}

// Hook para buscar as "busy ranges" do Google Calendar pessoal dos consultores
// via edge `get-gcal-busy`. O frontend não pode ler os refresh tokens (segredo
// server-side), então a função embrulha `fetchGCalBusyMap`. Em erro retorna
// `{}` — degrada pra "sem busy" em vez de travar o calendário inteiro
// (espelha o comportamento server "sem token → []").
function useAllGCalBusy(consultantIds: string[], startDate: Date, endDate: Date) {
  const fromStr = format(startDate, 'yyyy-MM-dd');
  const toStr = format(endDate, 'yyyy-MM-dd');
  return useQuery({
    queryKey: ['all-consultant-gcal-busy', consultantIds, fromStr, toStr],
    queryFn: async (): Promise<Record<string, BusyRange[]>> => {
      if (consultantIds.length === 0) return {};
      const { data, error } = await supabase.functions.invoke('get-gcal-busy', {
        body: {
          user_ids: consultantIds,
          from_iso: `${fromStr}T00:00:00-03:00`,
          to_iso: `${toStr}T23:59:59-03:00`,
        },
      });
      if (error) return {};
      return ((data as { busy?: Record<string, BusyRange[]> })?.busy) ?? {};
    },
    enabled: consultantIds.length > 0,
    staleTime: 60 * 1000,
    retry: 1,
  });
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Verifica se o slot [startTime, endTime) conflita com alguma sessão.
 * Por padrão (bufferMinutes=0) trata como simples overlap. Com bufferMinutes>0,
 * trata como conflito qualquer slot que comece dentro de `bufferMinutes` após
 * o fim da sessão OU termine dentro de `bufferMinutes` antes do início dela —
 * pra dar tempo do consultor se preparar entre reuniões.
 */
export function isTimeBooked(
  startTime: string,
  endTime: string,
  sessions: ConsultingSession[],
  bufferMinutes = 0,
): boolean {
  const slotStart = timeToMinutes(startTime);
  const slotEnd = timeToMinutes(endTime);
  return sessions.some(session => {
    const sessionStart = timeToMinutes(session.start_time);
    const sessionEnd = timeToMinutes(session.end_time);
    return !(slotStart >= sessionEnd + bufferMinutes || slotEnd + bufferMinutes <= sessionStart);
  });
}

interface ConsultantBlockSlim {
  consultant_id: string;
  block_date: string;
  start_time: string;
  end_time: string;
}

export function isTimeBlocked(startTime: string, endTime: string, blocks: ConsultantBlockSlim[]): boolean {
  return blocks.some(block => {
    return !(startTime >= block.end_time || endTime <= block.start_time);
  });
}

export interface AggregatedAvailabilityOptions {
  /** When provided, only show this consultant's availability */
  consultantId?: string;
  /** Skip the 15-day buffer after Insight 360° (for KR follow-up meetings) */
  skipBuffer?: boolean;
  /** Hard ceiling for selectable dates (e.g., OKR start + 2 months) */
  maxDate?: Date;
}

/**
 * Hook principal que agrega disponibilidade de consultores.
 * Uses fixed business hours — no per-consultant availability config needed.
 * Pass options.consultantId to filter to a single consultant (for KR meetings).
 * Pass options.skipBuffer to start from today instead of 15 days after Insight 360°.
 */
export function useAggregatedAvailability(
  insight360CompletedAt: Date | null,
  options?: AggregatedAvailabilityOptions,
) {
  const insight360DateStr = insight360CompletedAt ? format(insight360CompletedAt, 'yyyy-MM-dd') : null;

  const minDate = useMemo(() => {
    if (options?.skipBuffer) {
      return startOfDay(addDays(new Date(), 1)); // tomorrow
    }
    const baseDate = insight360DateStr ? new Date(insight360DateStr + 'T00:00:00') : new Date();
    return startOfDay(addDays(baseDate, MIN_DAYS_AFTER_INSIGHT_360));
  }, [insight360DateStr, options?.skipBuffer]);

  const maxDate = useMemo(() => {
    return computeBookingMaxDate(minDate, new Date(), options?.maxDate);
  }, [minDate, options?.maxDate]);

  const minDateStr = format(minDate, 'yyyy-MM-dd');
  const maxDateStr = format(maxDate, 'yyyy-MM-dd');

  const stableMinDate = useMemo(() => new Date(minDateStr + 'T00:00:00'), [minDateStr]);
  const stableMaxDate = useMemo(() => new Date(maxDateStr + 'T23:59:59'), [maxDateStr]);

  const { data: consultants, isLoading: loadingConsultants } = useConsultants(options?.consultantId);

  const consultantIds = useMemo(() =>
    consultants?.map(c => c.id) || [],
    [consultants]
  );

  const { data: allSessions } = useAllSessions(consultantIds, stableMinDate, stableMaxDate);
  const { data: allBlocks } = useAllBlocks(consultantIds, stableMinDate, stableMaxDate);
  const { data: allInternalEvents } = useAllInternalEvents(consultantIds, stableMinDate, stableMaxDate);
  const { data: allHolidayOverrides } = useAllHolidayOverrides(consultantIds, stableMinDate, stableMaxDate);
  const { data: gcalBusy } = useAllGCalBusy(consultantIds, stableMinDate, stableMaxDate);

  const aggregatedDates = useMemo((): AggregatedAvailableDate[] => {
    if (!consultants || consultants.length === 0) return [];

    const dates: AggregatedAvailableDate[] = [];
    const today = startOfDay(new Date());

    for (let d = new Date(minDate); d <= maxDate; d = addDays(d, 1)) {
      if (isBefore(d, today)) continue;

      // Skip weekends and one-off blocked dates. Holidays are filtered per
      // consultant below (a consultant who has an override works on the holiday).
      const dow = d.getDay();
      if (dow === 0 || dow === 6) continue;

      const dateStr = format(d, 'yyyy-MM-dd');
      if (dateStr === '2026-05-04') continue;

      const dateIsHoliday = isHoliday(d);

      const slotMap = new Map<string, string[]>();

      for (const consultant of consultants) {
        // On holidays, only consider consultants who explicitly declared they
        // work that day.
        if (dateIsHoliday) {
          const hasOverride = (allHolidayOverrides ?? []).some(
            (o) => o.consultant_id === consultant.id && o.override_date === dateStr,
          );
          if (!hasOverride) continue;
        }

        const consultantSessions = allSessions?.filter(s => s.consultant_id === consultant.id && s.session_date === dateStr) || [];
        const consultantBlocks = [
          ...(allBlocks?.filter(b => b.consultant_id === consultant.id && b.block_date === dateStr) ?? []),
          ...(allInternalEvents?.filter(b => b.consultant_id === consultant.id && b.block_date === dateStr) ?? []),
        ];
        const consultantBusy = gcalBusy?.[consultant.id] ?? [];

        // Max 3 sessions per consultant per day
        if (consultantSessions.length >= MAX_SESSIONS_PER_CONSULTANT_PER_DAY) continue;

        // Check each fixed slot for booked sessions (com buffer de 30min),
        // bloqueios manuais (sem buffer — bloqueio já é definido pelo consultor)
        // ou eventos Busy do Google Calendar pessoal do consultor.
        for (const slot of FIXED_SLOTS) {
          if (isTimeBooked(slot.time, slot.endTime, consultantSessions, SLOT_BUFFER_MINUTES)) continue;
          if (isTimeBlocked(slot.time, slot.endTime, consultantBlocks)) continue;
          if (slotOverlapsBusy(
            slotIsoBrazil(dateStr, slot.time),
            slotIsoBrazil(dateStr, slot.endTime),
            consultantBusy,
          )) continue;
          const key = `${slot.time}-${slot.endTime}`;
          const existing = slotMap.get(key) || [];
          existing.push(consultant.id);
          slotMap.set(key, existing);
        }
      }

      if (slotMap.size > 0) {
        const aggregatedSlots: AggregatedTimeSlot[] = [];

        slotMap.forEach((cIds, key) => {
          const [time, endTime] = key.split('-');
          aggregatedSlots.push({
            time,
            endTime,
            available: true,
            consultantIds: cIds,
          });
        });

        aggregatedSlots.sort((a, b) => a.time.localeCompare(b.time));

        dates.push({
          date: new Date(d),
          slots: aggregatedSlots,
        });
      }
    }

    return dates;
  }, [consultants, allSessions, allBlocks, allInternalEvents, allHolidayOverrides, gcalBusy, minDate, maxDate]);

  return {
    aggregatedDates,
    consultants: consultants || [],
    minDate,
    maxDate,
    isLoading: loadingConsultants,
  };
}
