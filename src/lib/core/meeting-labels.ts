/**
 * Rótulos de exibição de `core.meetings.kind` e do status da reunião.
 *
 * Estavam duplicados literalmente em CoreAgenda, CoreTransferMeetingDialog e
 * EmpresaAtasTab. Além da duplicação, exportar a constante de dentro de um
 * arquivo de componente quebra o fast refresh do Vite
 * (`react-refresh/only-export-components`) — por isso o módulo próprio.
 */
export const KIND_LABELS: Record<string, string> = {
  entrevista_dono: "Entrevista — Dono",
  entrevista_lider: "Entrevista — Líder",
  reuniao_quinzenal: "Quinzenal",
  devolutiva: "Devolutiva",
  consolidacao: "Consolidação",
  other: "Reunião",
};

/** Espelha o CHECK de `core.meetings.status`. */
export const MEETING_STATUS_LABELS: Record<string, string> = {
  scheduled: "Agendada",
  confirmed: "Confirmada",
  completed: "Concluída",
  cancelled: "Cancelada",
  no_show: "Não compareceu",
};
