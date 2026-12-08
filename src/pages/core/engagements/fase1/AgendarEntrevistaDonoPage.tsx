import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { format, parseISO } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { useEngagement } from "@/hooks/core/useEngagements";
import {
  useCSAvailability,
  useBookDonoInterview,
} from "@/hooks/core/useCSAvailability";
import {
  BookingCalendar,
  poolSlotsToAggregated,
} from "@/components/booking/BookingCalendar";
import {
  earliestBookableDay,
  isSlotWithinLeadTime,
  LEADER_MIN_LEAD_TIME_HOURS,
} from "@/lib/core/booking-rules";
import type { AggregatedTimeSlot } from "@/hooks/useAggregatedAvailability";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";

/**
 * Full-page calendar screen for the owner to self-book their Imersão
 * entrevista against the CS pool. Reuses the same <BookingCalendar />
 * used by Vanguard's `/agendar-reuniao` and the public leader booking
 * page so all three flows share one piece of UI.
 *
 * Routed at `/core/engagements/:engagementId/agendar-entrevista`.
 */
export default function AgendarEntrevistaDonoPage() {
  const navigate = useNavigate();
  const { engagementId } = useParams<{ engagementId: string }>();
  const { data: engagement, isLoading: engagementLoading } =
    useEngagement(engagementId);
  const { data: availability, isLoading: slotsLoading } =
    useCSAvailability(engagementId);
  const slots = availability?.slots ?? [];
  const book = useBookDonoInterview();

  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AggregatedTimeSlot | null>(null);

  // Data mínima = now() + 24h, para todos (dono e staff marcando em nome
  // dele). A edge `core-get-cs-availability` já filtra server-side;
  // re-aplicamos aqui pra cobrir cache (staleTime de 30s) e UX. A edge
  // `core-book-dono-interview` re-valida na confirmação.
  const aggregatedDates = useMemo(() => {
    const nowMs = Date.now();
    const filtered = slots.filter(
      (s) => !isSlotWithinLeadTime(s.available_date, s.start_time, nowMs),
    );
    return poolSlotsToAggregated(filtered);
  }, [slots]);

  // Âncora do mês: dia de Brasília de now() + 24h, como meia-noite local —
  // mesmo formato das células de `poolSlotsToAggregated`.
  const minDate = parseISO(earliestBookableDay());

  async function handleConfirm() {
    if (!engagementId || !selectedDate || !selectedSlot) return;
    await book.mutateAsync({
      engagement_id: engagementId,
      session_date: format(selectedDate, "yyyy-MM-dd"),
      start_time: selectedSlot.time,
      end_time: selectedSlot.endTime,
    });
    navigate(`/core/engagements/${engagementId}/imersao`);
  }

  const header = (
    <CorePageHeader
      fase="imersao"
      back={{
        to: `/core/engagements/${engagementId}/imersao`,
        label: "Imersão",
      }}
      title="Agende sua entrevista"
      description="Escolha o dia e o horário da sua conversa com o time de consultoras BRL. É ela que abre a Imersão: depois de marcar, as próximas etapas são liberadas."
    />
  );

  if (engagementLoading) {
    return (
      <div className="space-y-6">
        {header}
        <Skeleton className="h-[420px] w-full max-w-4xl rounded-xl" />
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
          title="Entrevista do Dono"
          subtitle={engagement?.company_name ?? "Sua empresa"}
          badge="Imersão"
          hostName="Time de Consultoras BRL Labs"
          isLoading={slotsLoading}
          aggregatedDates={aggregatedDates}
          minDate={minDate}
          minDateNote={`Agende com pelo menos ${LEADER_MIN_LEAD_TIME_HOURS}h de antecedência.`}
          selectedDate={selectedDate}
          onSelectDate={(d) => {
            setSelectedDate(d);
            setSelectedSlot(null);
          }}
          selectedSlot={selectedSlot}
          onSelectSlot={setSelectedSlot}
          onConfirm={handleConfirm}
          isConfirming={book.isPending}
          confirmLabel="Confirmar entrevista"
          confirmingLabel="Agendando..."
        />
      </motion.div>
    </div>
  );
}
