import type { FaseImplementacao } from "@/types/implementation-timeline";
import type { AiTimelinePhase } from "@/types/brand-audit";

export type { PlanningProgress, KpiEvidence } from "@/types/implementation-timeline";

/**
 * Adapts brand audit AI timeline phases into the FaseImplementacao format
 * used by PlanejamentoGantt and KpiEvidenceDialog.
 */
export function adaptBrandAuditPhases(phases: AiTimelinePhase[]): FaseImplementacao[] {
  return phases.map((phase) => ({
    fase: phase.phase,
    nome: phase.name,
    periodo: phase.period,
    objetivo: phase.focus,
    execucoes: phase.deliverables.map((d) => d.title),
    resultado_esperado: phase.focus,
  }));
}
