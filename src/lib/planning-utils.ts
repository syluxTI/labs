import type { FaseImplementacao } from "@/types/implementation-timeline";
import type { PlanningProgress } from "@/types/implementation-timeline";

export type PhaseStatus = "completa" | "em_andamento" | "pendente";

export function computePhaseStatus(
  fase: FaseImplementacao,
  progress: PlanningProgress,
): PhaseStatus {
  const bools = progress[String(fase.fase)];
  if (!bools || bools.length === 0) return "pendente";
  const checked = bools.filter(Boolean).length;
  if (checked === 0) return "pendente";
  if (checked === fase.execucoes.length) return "completa";
  return "em_andamento";
}

export function computeOverallProgress(
  fases: FaseImplementacao[],
  progress: PlanningProgress,
): number {
  let total = 0;
  let done = 0;
  for (const fase of fases) {
    total += fase.execucoes.length;
    const bools = progress[String(fase.fase)];
    if (bools) {
      done += bools.filter(Boolean).length;
    }
  }
  if (total === 0) return 0;
  return Math.round((done / total) * 100);
}

/**
 * Ensures progress arrays match the current execucoes length per phase.
 * Handles timeline regeneration gracefully — trims or extends as needed.
 */
export function initializeProgress(
  fases: FaseImplementacao[],
  existing: PlanningProgress | null | undefined,
): PlanningProgress {
  const result: PlanningProgress = {};
  for (const fase of fases) {
    const key = String(fase.fase);
    const prev = existing?.[key] ?? [];
    const arr = new Array(fase.execucoes.length).fill(false);
    // Preserve existing checked states up to the min length
    for (let i = 0; i < Math.min(prev.length, arr.length); i++) {
      arr[i] = !!prev[i];
    }
    result[key] = arr;
  }
  return result;
}
