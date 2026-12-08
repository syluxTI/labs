import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { type Fase } from "@/lib/core-methodology";
import { estadosDasFases } from "@/lib/core/journey";

/**
 * Per-phase state derived from `core.cycles.current_fase`.
 *
 * - `completed` — the cycle has already moved past this phase (its gate
 *   was signed off; the artifacts produced there are frozen).
 * - `active`    — the cycle is currently in this phase. Owners are
 *   expected to act here.
 * - `locked`    — the cycle hasn't reached this phase yet. Hidden from
 *   the owner's clickable surface; staff can still inspect.
 *
 * Staff (`isStaffOverride`) can navigate freely — the hook still returns
 * the canonical state so the visual cue (check / yellow / lock) is
 * preserved for diagnostic purposes; gate decisions on click happen at
 * the render layer based on the role.
 */
export type PhaseState = "completed" | "active" | "locked";

export interface CoreJourneyProgress {
  phaseStates: Record<Fase, PhaseState>;
  currentFase: Fase | null;
  isLoading: boolean;
}

export function useCoreJourneyProgress(
  engagementId: string | undefined,
): CoreJourneyProgress {
  const { data: cycle, isLoading } = useActiveCycle(engagementId);

  return useMemo<CoreJourneyProgress>(() => {
    const currentFase = (cycle?.current_fase as Fase | undefined) || null;
    return { phaseStates: estadosDasFases(currentFase), currentFase, isLoading };
  }, [cycle?.current_fase, isLoading]);
}
