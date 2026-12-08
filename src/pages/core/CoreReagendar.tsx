import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Calendar,
  CalendarClock,
  CalendarX,
  Clock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import {
  format,
  addMonths,
  subMonths,
  isSameDay,
  isSameMonth,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  parseISO,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useAuthContext } from "@/contexts/AuthContext";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import {
  useCsAvailability,
  useRescheduleCoreMeeting,
  type CoreCsAvailabilitySlot,
} from "@/hooks/core/useCoreAgenda";
import type { CoreMeeting } from "@/hooks/core/useCoreMeetings";
import { availabilityHostForMeeting } from "@/lib/core/reschedule-availability";
import {
  earliestBookableDay,
  isSlotWithinLeadTime,
  LEADER_MIN_LEAD_TIME_HOURS,
} from "@/lib/core/booking-rules";

interface MeetingWithContext extends CoreMeeting {
  company_name: string | null;
  participant_name: string | null;
}

const KIND_LABELS: Record<string, string> = {
  entrevista_dono: "Entrevista — Dono",
  entrevista_lider: "Entrevista — Líder",
  reuniao_quinzenal: "Quinzenal",
  devolutiva: "Devolutiva",
  consolidacao: "Consolidação",
  other: "Reunião",
};

/**
 * Tela de reagendamento de uma reunião do CORE. Mostra a reunião atual,
 * deixa o CS escolher um novo slot do pool (`core-get-cs-availability`)
 * e dispara `core-reschedule-meeting` que recria o evento GCal e atualiza
 * a row. Acesso restrito a CS.
 */
export default function CoreReagendar() {
  const navigate = useNavigate();
  const { meetingId } = useParams<{ meetingId: string }>();
  const { role } = useAuthContext();
  // CS, consultor e admin podem reagendar (admin tem visão total da agenda).
  const isAgendaUser =
    role === "cs" || role === "consultant" || role === "admin";

  // Primeiro dia com slot possível (now() + 24h, calendário de Brasília): o
  // calendário abre nele e não volta para meses anteriores, que não têm
  // horário agendável. No último dia do mês isso já é o mês seguinte.
  const [minDay] = useState(() => parseISO(earliestBookableDay()));
  const [currentMonth, setCurrentMonth] = useState(minDay);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<CoreCsAvailabilitySlot | null>(
    null,
  );

  const { data: meeting, isLoading: loadingMeeting } = useQuery({
    queryKey: ["core", "reschedule-meeting", meetingId] as const,
    queryFn: async (): Promise<MeetingWithContext | null> => {
      if (!meetingId) return null;
      const { data, error } = await coreClient
        .from("meetings")
        .select("*")
        .eq("id", meetingId)
        .single();
      if (error) throw error;
      const m = data as CoreMeeting;

      // Resolve nome da empresa + participante em queries auxiliares.
      let companyName: string | null = null;
      let participantName: string | null = null;
      const { data: eng } = await coreClient
        .from("engagements")
        .select("company_id")
        .eq("id", m.engagement_id)
        .maybeSingle();
      if (eng?.company_id) {
        const { data: company } = await supabase
          .from("companies")
          .select("name")
          .eq("id", eng.company_id)
          .maybeSingle();
        companyName = company?.name ?? null;
      }
      if (m.participant_user_id) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", m.participant_user_id)
          .maybeSingle();
        participantName = profile?.full_name ?? null;
      } else if (m.leader_contact_id) {
        const { data: contact } = await coreClient
          .from("leader_contacts")
          .select("full_name")
          .eq("id", m.leader_contact_id)
          .maybeSingle();
        participantName = contact?.full_name ?? null;
      }

      return { ...m, company_name: companyName, participant_name: participantName };
    },
    enabled: !!meetingId,
  });

  // De quem é a agenda que a tela oferece — ver o porquê da regra em
  // `reschedule-availability.ts`, onde ela está isolada e coberta por teste.
  const availabilityHostId = availabilityHostForMeeting(meeting);
  const { data: slots = [], isLoading: loadingSlots } = useCsAvailability(60, {
    hostUserId: availabilityHostId,
    // Sem a reunião carregada não dá pra saber de quem é a agenda — buscar
    // agora traria o pool e mostraria os horários errados por um instante.
    enabled: !!meeting,
  });
  const reschedule = useRescheduleCoreMeeting();

  // Agrupa slots por data. Data mínima = now() + 24h, também para staff: a
  // edge já corta (`core-get-cs-availability`), re-aplicamos pra cobrir o
  // cache do React Query. `core-reschedule-meeting` re-valida na confirmação.
  const slotsByDate = useMemo(() => {
    const nowMs = Date.now();
    const map = new Map<string, CoreCsAvailabilitySlot[]>();
    for (const s of slots) {
      if (isSlotWithinLeadTime(s.available_date, s.start_time, nowMs)) continue;
      const arr = map.get(s.available_date) ?? [];
      arr.push(s);
      map.set(s.available_date, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.start_time.localeCompare(b.start_time));
    }
    return map;
  }, [slots]);

  // Quando os slots chegam, pula para o mês do primeiro dia livre — o mês de
  // `minDay` pode estar todo ocupado. Só uma vez, para não brigar com a
  // navegação manual.
  const firstAvailableDay = useMemo(
    () => [...slotsByDate.keys()].sort()[0] ?? null,
    [slotsByDate],
  );
  const anchoredRef = useRef(false);
  useEffect(() => {
    if (anchoredRef.current || !firstAvailableDay) return;
    anchoredRef.current = true;
    setCurrentMonth(parseISO(firstAvailableDay));
  }, [firstAvailableDay]);

  const isDateAvailable = (date: Date) => {
    const key = format(date, "yyyy-MM-dd");
    return (slotsByDate.get(key)?.length ?? 0) > 0;
  };

  const calendarDays = useMemo(() => {
    const ms = startOfMonth(currentMonth);
    const me = endOfMonth(currentMonth);
    const days = eachDayOfInterval({ start: ms, end: me });
    const startPadding = getDay(ms);
    return { days, startPadding };
  }, [currentMonth]);

  const selectedSlots = selectedDate
    ? slotsByDate.get(format(selectedDate, "yyyy-MM-dd")) ?? []
    : [];

  async function handleConfirm() {
    if (!meeting || !selectedDate || !selectedSlot) return;
    try {
      await reschedule.mutateAsync({
        meeting_id: meeting.id,
        new_date: format(selectedDate, "yyyy-MM-dd"),
        new_start: selectedSlot.start_time,
        new_end: selectedSlot.end_time,
      });
      navigate("/core/agenda");
    } catch {
      // toast já feito pelo hook
    }
  }

  if (!isAgendaUser) {
    return <Navigate to="/core" replace />;
  }

  if (loadingMeeting) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-72" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (!meeting) {
    return (
      <div className="space-y-6">
        <CorePageHeader
          back={{ to: "/core/agenda", label: "Agenda" }}
          eyebrow="Operação"
          eyebrowIcon={CalendarClock}
          title="Reagendar reunião"
        />
        <CoreEmptyState icon={CalendarX} title="Reunião não encontrada">
          Ela pode ter sido excluída ou o link está incorreto.
        </CoreEmptyState>
      </div>
    );
  }

  const currentDt = new Date(`${meeting.session_date}T${meeting.start_time}`);

  return (
    <div className="space-y-6">
      <CorePageHeader
        back={{ to: "/core/agenda", label: "Agenda" }}
        eyebrow="Operação"
        eyebrowIcon={CalendarClock}
        title="Reagendar reunião"
        description={
          <>
            {meeting.company_name ?? "(sem empresa)"} ·{" "}
            {meeting.participant_name ?? "—"}
          </>
        }
      />

      <CorePanel
        icon={Clock}
        title="Horário atual"
        action={
          <Chip tone="neutral">{KIND_LABELS[meeting.kind] ?? meeting.kind}</Chip>
        }
      >
        <p className="text-sm first-letter:uppercase">
          {format(currentDt, "EEEE, dd 'de' MMMM 'às' HH:mm", { locale: ptBR })}
          {" — "}
          {meeting.end_time.slice(0, 5)}
        </p>
      </CorePanel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Calendário com datas disponíveis */}
        <section className="rounded-xl border border-border bg-card">
          <div className="flex items-center gap-2 p-5 pb-3">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Mês anterior"
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              disabled={isSameMonth(currentMonth, minDay)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h2 className="flex-1 text-center text-base font-semibold capitalize">
              {format(currentMonth, "MMMM yyyy", { locale: ptBR })}
            </h2>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Próximo mês"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="px-5 pb-5">
            {loadingSlots ? (
              <Skeleton className="h-64 w-full rounded-lg" />
            ) : (
              <div className="grid grid-cols-7 gap-1">
                {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
                  <div
                    key={d}
                    className="py-1 text-center text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
                  >
                    {d}
                  </div>
                ))}
                {Array.from({ length: calendarDays.startPadding }).map((_, i) => (
                  <div key={`pad-${i}`} />
                ))}
                {calendarDays.days.map((date) => {
                  const available = isDateAvailable(date);
                  const isCurrentMonth = isSameMonth(date, currentMonth);
                  const isSelected =
                    selectedDate && isSameDay(selectedDate, date);
                  return (
                    <button
                      key={date.toISOString()}
                      disabled={!available}
                      onClick={() => {
                        setSelectedDate(date);
                        setSelectedSlot(null);
                      }}
                      className={cn(
                        "aspect-square rounded-lg p-1 text-sm tabular-nums transition-colors",
                        !isCurrentMonth && "text-muted-foreground/40",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : available
                            ? "hover:bg-accent border border-primary/30"
                            : "text-muted-foreground/50 cursor-not-allowed",
                      )}
                    >
                      {format(date, "d")}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Slots do dia selecionado */}
        <CorePanel
          icon={Calendar}
          title={
            selectedDate
              ? format(selectedDate, "dd 'de' MMMM", { locale: ptBR })
              : "Escolha uma data"
          }
        >
          {!selectedDate ? (
            <p className="text-sm text-muted-foreground">
              Clique em uma data disponível no calendário para ver os
              horários. O novo horário precisa ser com pelo menos{" "}
              {LEADER_MIN_LEAD_TIME_HOURS}h de antecedência.
            </p>
          ) : selectedSlots.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sem horários nesta data.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {selectedSlots.map((s) => {
                const isSelected =
                  selectedSlot?.start_time === s.start_time &&
                  selectedSlot?.available_date === s.available_date;
                return (
                  <button
                    key={`${s.available_date}-${s.start_time}`}
                    onClick={() => setSelectedSlot(s)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-sm tabular-nums transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-border hover:border-primary/50",
                    )}
                  >
                    {s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}
                  </button>
                );
              })}
            </div>
          )}
        </CorePanel>
      </div>

      {/* Confirmação */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="text-sm">
          {selectedDate && selectedSlot ? (
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              Novo horário:{" "}
              <strong>
                {format(selectedDate, "EEE, dd/MM", { locale: ptBR })} ·{" "}
                {selectedSlot.start_time.slice(0, 5)} –{" "}
                {selectedSlot.end_time.slice(0, 5)}
              </strong>
            </span>
          ) : (
            <span className="text-muted-foreground">
              Escolha uma data e um horário pra continuar.
            </span>
          )}
        </div>
        <Button
          disabled={!selectedDate || !selectedSlot || reschedule.isPending}
          onClick={handleConfirm}
        >
          {reschedule.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : null}
          Confirmar reagendamento
        </Button>
      </div>
    </div>
  );
}
