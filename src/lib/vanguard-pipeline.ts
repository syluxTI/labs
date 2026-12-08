/**
 * Pipeline do Vanguard: as colunas do quadro e em qual delas cada empresa
 * aparece. Compartilhado pelo quadro (CompanyKanbanBoard) e pela exportação
 * em planilha, para os dois nunca divergirem.
 */

export interface KanbanColumn {
  id: string;
  label: string;
  color: string;
  statuses: string[];
}

export const KANBAN_COLUMNS: KanbanColumn[] = [
  {
    id: "onboarding",
    label: "Onboarding",
    color: "bg-[#686868]",
    statuses: [
      "client_registered",
      "client_pending_approval",
      "client_reproved_cs",
      "client_approved_cs",
    ],
  },
  {
    id: "diagnostico",
    label: "Insight 360°",
    color: "bg-[#686868]",
    statuses: ["responding_forms", "responding_devolutiva"],
  },
  {
    id: "devolutiva",
    label: "Devolutiva",
    color: "bg-[#93000E]",
    statuses: [
      "devolutiva_awaiting_schedule",
      "devolutiva_scheduled",
      "devolutiva_completed",
      "devolutiva_pending_approval",
    ],
  },
  {
    id: "kr1",
    label: "KR 1",
    color: "bg-[#93000E]",
    statuses: ["action_plan_kr1_doing", "meeting_kr1_pending_schedule", "meeting_kr1_scheduled"],
  },
  {
    id: "kr2",
    label: "KR 2",
    color: "bg-[#93000E]",
    statuses: ["action_plan_kr2_doing", "meeting_kr2_pending_schedule", "meeting_kr2_scheduled"],
  },
  {
    id: "kr3",
    label: "KR 3",
    color: "bg-[#93000E]",
    statuses: ["action_plan_kr3_doing", "meeting_kr3_pending_schedule", "meeting_kr3_scheduled"],
  },
  {
    id: "kr4",
    label: "KR 4",
    color: "bg-[#93000E]",
    statuses: ["action_plan_kr4_doing", "meeting_kr4_pending_schedule", "meeting_kr4_scheduled"],
  },
  {
    id: "kr5",
    label: "KR 5",
    color: "bg-[#93000E]",
    statuses: ["action_plan_kr5_doing", "meeting_kr5_pending_schedule", "meeting_kr5_scheduled"],
  },
  {
    id: "final_meeting",
    label: "Reunião Final",
    color: "bg-[#93000E]",
    statuses: ["final_devolutiva", "final_meeting_pending_schedule", "final_meeting_scheduled"],
  },
  {
    id: "finalizacao",
    label: "Concluído",
    color: "bg-[#93000E]",
    statuses: ["cycle_completed"],
  },
];

const DEVOLUTIVA_STATUSES = new Set([
  "devolutiva_awaiting_schedule",
  "devolutiva_scheduled",
  "devolutiva_completed",
]);

/**
 * Status com que a empresa aparece no quadro: devolutiva já publicada conta
 * como "KR 1 · Executando", mesmo que o journey_status ainda não tenha virado.
 */
export function statusNoQuadro(c: { journey_status: string; reports_published_at?: string | null }): string {
  return c.reports_published_at && DEVOLUTIVA_STATUSES.has(c.journey_status)
    ? "action_plan_kr1_doing"
    : c.journey_status;
}

/** Coluna do quadro de um status (null = a empresa não aparece no quadro). */
export function colunaDoStatus(status: string): { coluna: KanbanColumn; ordem: number; ordemStatus: number } | null {
  for (let i = 0; i < KANBAN_COLUMNS.length; i++) {
    const j = KANBAN_COLUMNS[i].statuses.indexOf(status);
    if (j >= 0) return { coluna: KANBAN_COLUMNS[i], ordem: i, ordemStatus: j };
  }
  return null;
}
