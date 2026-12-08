/**
 * Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o
 * dashboard do cliente e o cabeçalho das páginas de fase.
 *
 * Antes cada tela declarava o próprio ícone/rota por fase (a sidebar tinha
 * a cópia "oficial"); centralizar aqui garante que a fase 3 tenha o mesmo
 * ícone, a mesma rota e a mesma explicação em qualquer lugar da plataforma.
 */
import {
  CalendarClock,
  Compass,
  Flag,
  Layers,
  Sparkles,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { FASES_ORDEM, type Fase } from "@/lib/core-methodology";
import type { PhaseState } from "@/hooks/core/useCoreJourneyProgress";

export const FASE_ICONS: Record<Fase, LucideIcon> = {
  imersao: Sparkles,
  diagnostico: TrendingUp,
  priorizacao: Compass,
  arquitetura: Layers,
  execucao_guiada: CalendarClock,
  consolidacao: Flag,
};

/**
 * Página "hub" de cada fase, relativa a `/core/engagements/:id`. As
 * sub-ferramentas vivem dentro dela, não na navegação.
 */
export const FASE_ROUTES: Record<Fase, string> = {
  imersao: "/imersao",
  diagnostico: "/score-maturidade",
  priorizacao: "/priorizacao",
  arquitetura: "/arquitetura",
  execucao_guiada: "/execucao",
  consolidacao: "/consolidacao",
};

/**
 * O que acontece em cada fase, na linguagem do dono — sem jargão da
 * metodologia. Aparece no dashboard, no stepper e no topo das páginas.
 */
export const FASE_RESUMO: Record<Fase, string> = {
  imersao:
    "Conhecemos o seu negócio: sua entrevista, os líderes do time e os documentos da empresa.",
  diagnostico:
    "Medimos a maturidade de cada área da empresa e apresentamos o diagnóstico para você.",
  priorizacao:
    "Decidimos juntos onde concentrar a energia deste ciclo — no máximo dois pilares.",
  arquitetura:
    "Desenhamos objetivos, indicadores e o plano de 16 semanas para os pilares escolhidos.",
  execucao_guiada:
    "O plano sai do papel: tarefas semanais com acompanhamento quinzenal do time BRL, e os indicadores medidos de perto no Controle.",
  consolidacao:
    "Fechamos o ciclo: o antes e depois, o parecer executivo e os próximos passos.",
};

/**
 * Fases em que o líder de pilar opera. As anteriores são trabalho do dono
 * com o time BRL — o líder as vê na trilha, mas não navega até elas.
 */
export const LEADER_FASES: readonly Fase[] = [
  "execucao_guiada",
  "consolidacao",
];

/** Número humano da fase (1–6). */
export function faseNumero(fase: Fase): number {
  return FASES_ORDEM.indexOf(fase) + 1;
}

export const TOTAL_FASES = FASES_ORDEM.length;

/** URL absoluta da página-hub de uma fase. */
export function faseHref(engagementId: string, fase: Fase): string {
  return `/core/engagements/${engagementId}${FASE_ROUTES[fase]}`;
}

/**
 * Fração 0–1 da jornada percorrida: fases concluídas contam inteiras, a
 * fase ativa conta metade (o cliente está "no meio" dela).
 */
export function journeyFraction(phaseStates: Record<Fase, PhaseState>): number {
  let count = 0;
  for (const fase of FASES_ORDEM) {
    const state = phaseStates[fase];
    if (state === "completed") count += 1;
    else if (state === "active") count += 0.5;
  }
  return count / TOTAL_FASES;
}

/** A fase já começou (está ativa ou concluída) no ciclo atual? */
export function faseAlcancada(
  currentFase: Fase | null,
  fase: Fase,
): boolean {
  if (!currentFase) return false;
  return FASES_ORDEM.indexOf(currentFase) >= FASES_ORDEM.indexOf(fase);
}

/**
 * Estado de cada fase dado a fase atual do ciclo (`core.cycles.current_fase`):
 * antes dela `completed`, ela `active` e o resto `locked`. Sem fase atual (ou
 * fase desconhecida), tudo `locked`.
 */
export function estadosDasFases(currentFase: Fase | null): Record<Fase, PhaseState> {
  const currentIdx = currentFase ? FASES_ORDEM.indexOf(currentFase) : -1;
  return FASES_ORDEM.reduce(
    (acc, fase, idx) => {
      if (currentIdx < 0) acc[fase] = "locked";
      else if (idx < currentIdx) acc[fase] = "completed";
      else if (idx === currentIdx) acc[fase] = "active";
      else acc[fase] = "locked";
      return acc;
    },
    {} as Record<Fase, PhaseState>,
  );
}
