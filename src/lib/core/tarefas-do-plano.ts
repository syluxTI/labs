/**
 * Vocabulário das tarefas do Plano de Execução — colunas, status e estado da
 * prova — num lugar só, para o quadro, o Mapa do CORE e os testes falarem a
 * mesma língua.
 *
 * Os status do banco têm nomes históricos que não batem com a tela: `in_review`
 * é a coluna "A fazer" e `in_progress` é "Em execução". O rótulo vale; o
 * nome da coluna no banco não aparece para ninguém.
 */
import type {
  EvidenceStatus,
  PlanActionProgress,
} from "@/hooks/core/usePlanProgress";
import type { Tom } from "@/lib/core/tema-do-cliente";

export type ColunaDoQuadro =
  | "pending"
  | "in_review"
  | "in_progress"
  | "done"
  | "refused";

const COLUNAS = new Set<string>([
  "pending",
  "in_review",
  "in_progress",
  "done",
  "refused",
]);

/** A coluna em que a tarefa aparece (status fora do quadro caem no Backlog). */
export function colunaDaTarefa(status: string | null | undefined): ColunaDoQuadro {
  return status && COLUNAS.has(status) ? (status as ColunaDoQuadro) : "pending";
}

/**
 * Estado da prova de execução de uma tarefa. Provas antigas, de antes do
 * ciclo de revisão, não têm estado gravado: se há conteúdo, contam como
 * enviadas.
 */
export function estadoDaProva(
  row: Pick<
    PlanActionProgress,
    "evidence_status" | "evidence_note" | "evidence_url" | "evidence_file_paths"
  >,
): EvidenceStatus | null {
  if (row.evidence_status) return row.evidence_status as EvidenceStatus;
  const temProva = Boolean(
    row.evidence_note || row.evidence_url || row.evidence_file_paths?.length,
  );
  return temProva ? "submitted" : null;
}

/**
 * As colunas do quadro na visão do cliente. O Backlog (`pending`) é a fila
 * de preparo do consultor e não aparece — nem a coluna, nem os cartões.
 */
export const COLUNAS_DO_CLIENTE: ReadonlyArray<{
  id: Exclude<ColunaDoQuadro, "pending">;
  rotulo: string;
  tom: Tom;
}> = [
  { id: "in_review", rotulo: "A fazer", tom: "marca" },
  { id: "in_progress", rotulo: "Em execução", tom: "info" },
  { id: "done", rotulo: "Concluídas", tom: "sucesso" },
  { id: "refused", rotulo: "Recusadas", tom: "perigo" },
];

/** Status de uma tarefa em listas (o Mapa do CORE, o seletor do cartão). */
export const STATUS_DA_TAREFA: Record<string, { rotulo: string; tom: Tom }> = {
  pending: { rotulo: "Planejada", tom: "neutro" },
  in_review: { rotulo: "A fazer", tom: "marca" },
  in_progress: { rotulo: "Em execução", tom: "info" },
  done: { rotulo: "Concluída", tom: "sucesso" },
  refused: { rotulo: "Recusada", tom: "perigo" },
  blocked: { rotulo: "Bloqueada", tom: "perigo" },
  cancelled: { rotulo: "Cancelada", tom: "neutro" },
};

export function statusDaTarefa(status: string | null | undefined): {
  rotulo: string;
  tom: Tom;
} {
  return (status && STATUS_DA_TAREFA[status]) || STATUS_DA_TAREFA.pending;
}

export const PROVA_DA_TAREFA: Record<EvidenceStatus, { rotulo: string; tom: Tom }> = {
  draft: { rotulo: "Prova em rascunho", tom: "neutro" },
  submitted: { rotulo: "Prova em avaliação", tom: "alerta" },
  approved: { rotulo: "Prova aprovada", tom: "sucesso" },
  rejected: { rotulo: "Prova rejeitada", tom: "perigo" },
};

/** O que o cliente enxerga do plano: tudo menos o Backlog do consultor. */
export function tarefasDoCliente<T extends Pick<PlanActionProgress, "status">>(
  rows: readonly T[],
): T[] {
  return rows.filter((r) => colunaDaTarefa(r.status) !== "pending");
}
