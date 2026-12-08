import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { format, startOfDay, addDays, isAfter } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarCheck, Lock } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthContext } from "@/contexts/AuthContext";
import { useEngagement } from "@/hooks/core/useEngagements";
import {
  useDevolutivaAvailability,
  useBookDevolutiva,
} from "@/hooks/core/useCSAvailability";
import { useDevolutivaGate } from "@/hooks/core/useDevolutivaGate";
import {
  DEVOLUTIVA_BLOCK_TEXT,
  devolutivaCarenciaHint,
} from "@/lib/core/devolutiva-copy";
import {
  BookingCalendar,
  poolSlotsToAggregated,
} from "@/components/booking/BookingCalendar";
import {
  DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO,
  isSlotWithinLeadTime,
} from "@/lib/core/booking-rules";
import type { AggregatedTimeSlot } from "@/hooks/useAggregatedAvailability";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";

/**
 * Tela do cliente para agendar a apresentação do Diagnóstico (devolutiva).
 *
 * Mesma estrutura da entrevista do dono (`AgendarEntrevistaDonoPage`) e o
 * mesmo `<BookingCalendar />` do Vanguard — muda a origem dos slots (só as
 * consultoras responsáveis pelo Diagnóstico) e o gate de liberação.
 *
 * Rota: `/core/engagements/:engagementId/agendar-devolutiva`.
 */
export default function AgendarDevolutivaPage() {
  const navigate = useNavigate();
  const { isStaff } = useAuthContext();
  const { engagementId } = useParams<{ engagementId: string }>();
  const { data: engagement, isLoading: engagementLoading } =
    useEngagement(engagementId);

  const gate = useDevolutivaGate(engagementId);
  // Staff agenda em nome do cliente mesmo com o gate fechado (antecipação
  // combinada, ciclo remendado) — a edge function isenta staff da mesma forma.
  const podeAgendar = isStaff || gate.allowed;

  // A carência empurra a primeira data selecionável. Staff é isento.
  const minDate = useMemo(() => {
    const hoje = startOfDay(addDays(new Date(), 0));
    if (isStaff || !gate.unlockDate) return hoje;
    const unlock = startOfDay(gate.unlockDate);
    return isAfter(unlock, hoje) ? unlock : hoje;
  }, [isStaff, gate.unlockDate]);

  // A janela padrão do endpoint são 21 dias A PARTIR DE HOJE. Com a carência
  // à frente, isso ofereceria só o resto dela: quem agenda no dia seguinte ao
  // sign-off veria 21 - 15 = 6 dias úteis de opção. Pede-se a carência + 21
  // para o cliente ter as mesmas ~3 semanas de escolha que a entrevista do
  // dono oferece (o servidor limita em 60).
  const dias = useMemo(() => {
    const hoje = startOfDay(new Date());
    const ateLiberar = Math.max(
      0,
      Math.ceil((minDate.getTime() - hoje.getTime()) / 86_400_000),
    );
    return Math.min(60, ateLiberar + 21);
  }, [minDate]);

  const { data: availability, isLoading: slotsLoading } =
    useDevolutivaAvailability(engagementId, { enabled: podeAgendar, days: dias });
  const book = useBookDevolutiva();

  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AggregatedTimeSlot | null>(null);

  const aggregatedDates = useMemo(() => {
    const slots = availability?.slots ?? [];
    if (isStaff) return poolSlotsToAggregated(slots);
    const nowMs = Date.now();
    // `minDate` só ancora o mês no BookingCalendar; quem habilita cada dia é
    // esta lista (`disabled={!isAvailable}`). Sem recortar aqui, uma data
    // dentro da carência continuaria clicável.
    const pisoIso = format(minDate, "yyyy-MM-dd");
    return poolSlotsToAggregated(
      slots.filter(
        (s) =>
          s.available_date >= pisoIso &&
          !isSlotWithinLeadTime(s.available_date, s.start_time, nowMs),
      ),
    );
  }, [availability, isStaff, minDate]);

  const voltar = () => navigate(`/core/engagements/${engagementId}/score-maturidade`);

  async function handleConfirm() {
    if (!engagementId || !selectedDate || !selectedSlot) return;
    await book.mutateAsync({
      engagement_id: engagementId,
      session_date: format(selectedDate, "yyyy-MM-dd"),
      start_time: selectedSlot.time,
      end_time: selectedSlot.endTime,
    });
    voltar();
  }

  const header = (
    <CorePageHeader
      fase="diagnostico"
      back={{
        to: `/core/engagements/${engagementId}/score-maturidade`,
        label: "Diagnóstico",
      }}
      title="Apresentação do Diagnóstico"
      description="O encontro em que a consultoria apresenta o resultado do Diagnóstico e tira as suas dúvidas. Escolha o dia e o horário que funcionam para você."
    />
  );

  if (engagementLoading || gate.isLoading) {
    return (
      <div className="space-y-6">
        {header}
        <Skeleton className="h-[420px] w-full max-w-4xl rounded-xl" />
      </div>
    );
  }

  // Já agendada: a tela não deve oferecer um segundo horário (a edge recusa
  // com 409 de qualquer forma).
  if (gate.scheduled) {
    return (
      <div className="space-y-6">
        {header}
        <CoreEmptyState icon={CalendarCheck} title="Apresentação já agendada">
          Sua apresentação do Diagnóstico está marcada para{" "}
          <span className="font-medium text-foreground">
            {format(
              new Date(`${gate.scheduled.session_date}T${gate.scheduled.start_time}`),
              "dd 'de' MMMM 'às' HH:mm",
              { locale: ptBR },
            )}
          </span>
          . Para remarcar, fale com seu CS.
        </CoreEmptyState>
      </div>
    );
  }

  if (!podeAgendar) {
    return (
      <div className="space-y-6">
        {header}
        <CoreEmptyState icon={Lock} title="Ainda não liberado">
          {gate.reason
            ? DEVOLUTIVA_BLOCK_TEXT[gate.reason]({
                unlockDate: gate.unlockDate,
                leadersInterviewed: gate.leadersInterviewed,
                leadersTotal: gate.leadersTotal,
              })
            : "A apresentação do Diagnóstico ainda não está liberada."}
        </CoreEmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-4xl"
      >
        <BookingCalendar
          title="Apresentação do Diagnóstico"
          subtitle={engagement?.company_name ?? "Sua empresa"}
          badge="Diagnóstico"
          hostName="Consultoria BRL Labs"
          isLoading={slotsLoading}
          aggregatedDates={aggregatedDates}
          minDate={minDate}
          minDateNote={
            !isStaff && gate.unlockDate && isAfter(startOfDay(gate.unlockDate), startOfDay(new Date()))
              ? devolutivaCarenciaHint(gate.unlockDate)
              : undefined
          }
          selectedDate={selectedDate}
          onSelectDate={(d) => {
            setSelectedDate(d);
            setSelectedSlot(null);
          }}
          selectedSlot={selectedSlot}
          onSelectSlot={setSelectedSlot}
          onConfirm={handleConfirm}
          isConfirming={book.isPending}
          confirmLabel="Confirmar apresentação"
          confirmingLabel="Agendando..."
        />
      </motion.div>
    </div>
  );
}
