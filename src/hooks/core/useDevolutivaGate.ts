import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useLeaderContacts } from "@/hooks/core/useLeaderContacts";
import { useCoreMeetings } from "@/hooks/core/useCoreMeetings";
import {
  canScheduleDevolutiva,
  type DevolutivaGateResult,
} from "@/lib/core/devolutiva-gate";

/**
 * Reúne os dados do ciclo e responde se o cliente já pode agendar a
 * apresentação do Diagnóstico.
 *
 * A regra em si mora em `@/lib/core/devolutiva-gate` (puro, testado); aqui só
 * buscamos os fatos. O servidor reavalia a mesma coisa em
 * `core-book-devolutiva` — esta camada é UX.
 */
export interface UseDevolutivaGateResult extends DevolutivaGateResult {
  isLoading: boolean;
  /** Devolutiva já marcada (não cancelada) do ciclo, se houver. */
  scheduled: { id: string; session_date: string; start_time: string; meeting_url: string | null } | null;
  cycleId: string | undefined;
}

export function useDevolutivaGate(
  engagementId: string | undefined,
): UseDevolutivaGateResult {
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: leaders, isLoading: leadersLoading } =
    useLeaderContacts(engagementId);
  const { data: liderMeetings, isLoading: liderLoading } = useCoreMeetings(
    cycle?.id,
    "entrevista_lider",
  );
  const { data: devolutivas, isLoading: devolutivaLoading } = useCoreMeetings(
    cycle?.id,
    "devolutiva",
  );

  const gate = useMemo(
    () =>
      canScheduleDevolutiva({
        currentFase: cycle?.current_fase,
        imersaoDocsValidatedAt: (cycle as { imersao_docs_validated_at?: string | null } | null)
          ?.imersao_docs_validated_at,
        lideresSkipped: (cycle as { lideres_skipped?: boolean | null } | null)?.lideres_skipped,
        leaders: leaders ?? [],
        liderMeetings: liderMeetings ?? [],
      }),
    [cycle, leaders, liderMeetings],
  );

  const scheduled = useMemo(() => {
    const ativa = (devolutivas ?? []).find((m) => m.status !== "cancelled");
    if (!ativa) return null;
    return {
      id: ativa.id,
      session_date: ativa.session_date,
      start_time: ativa.start_time,
      meeting_url: ativa.meeting_url ?? null,
    };
  }, [devolutivas]);

  return {
    ...gate,
    scheduled,
    cycleId: cycle?.id,
    isLoading:
      cycleLoading || leadersLoading || liderLoading || devolutivaLoading,
  };
}
