/**
 * O que falta para uma fase do ciclo ser liberada.
 *
 * A ordem das fases é a da metodologia (`FASES_ORDEM`): para abrir o
 * Diagnóstico, a Imersão precisa estar concluída. Esta função responde
 * "quais quests pendentes separam o ciclo da fase alvo", agrupadas por fase,
 * a partir do que `usePhaseQuests` já derivou.
 *
 * Função pura de propósito — o painel do console (`ConsoleFaseGate`) só
 * renderiza o resultado, e os testes cobrem a regra aqui.
 */
import { FASES_ORDEM, type Fase } from "@/lib/core-methodology";
import type { PhaseQuest } from "@/hooks/core/usePhaseQuests";

export interface FaseGateBlock {
  fase: Fase;
  /** Quests pendentes que travam o avanço (exclui `displayOnly`). */
  quests: PhaseQuest[];
}

export interface FaseGateResult {
  /** `true` quando o ciclo ainda não alcançou a fase alvo. */
  locked: boolean;
  /** A fase que precisa ser concluída primeiro — a atual do ciclo. */
  blockingFase: Fase | null;
  /** Fases entre a atual (inclusive) e a alvo (exclusive) com pendências. */
  blocks: FaseGateBlock[];
  /** Quests `displayOnly` pendentes: acompanhamento, não travam nada. */
  informational: PhaseQuest[];
}

const EMPTY: FaseGateResult = {
  locked: false,
  blockingFase: null,
  blocks: [],
  informational: [],
};

export function computeFaseGate(
  targetFase: Fase,
  currentFase: Fase | null,
  quests: Record<Fase, PhaseQuest[]>,
): FaseGateResult {
  if (!currentFase) return EMPTY;

  const targetIdx = FASES_ORDEM.indexOf(targetFase);
  const currentIdx = FASES_ORDEM.indexOf(currentFase);
  // Fase desconhecida ou já alcançada (atual/passada) — nada a destravar.
  if (targetIdx < 0 || currentIdx < 0 || targetIdx <= currentIdx) return EMPTY;

  const blocks: FaseGateBlock[] = [];
  const informational: PhaseQuest[] = [];

  for (const fase of FASES_ORDEM.slice(currentIdx, targetIdx)) {
    const pending = (quests[fase] ?? []).filter((q) => !q.done);
    const blocking = pending.filter((q) => !q.displayOnly);
    informational.push(...pending.filter((q) => q.displayOnly));
    if (blocking.length > 0) blocks.push({ fase, quests: blocking });
  }

  return { locked: true, blockingFase: currentFase, blocks, informational };
}
