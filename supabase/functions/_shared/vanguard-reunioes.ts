// Reuniões do Vanguard marcadas pela equipe (Agenda › Nova reunião, Reagendar,
// Cancelar): quem pode e o que o cancelamento desfaz na jornada da empresa.

/**
 * Papéis do Vanguard que marcam, reagendam e cancelam reuniões em nome do
 * cliente. Diretor fica guardado como `admin` no user_roles_v2.
 */
export const PAPEIS_QUE_GERENCIAM_REUNIOES = ["cs", "consultant", "admin"] as const;

/**
 * Etapa para onde a empresa volta quando a reunião é cancelada — o inverso do
 * que o `assign-consultant` faz ao marcar:
 *
 *   devolutiva            → devolutiva_scheduled  ⇄ devolutiva_awaiting_schedule
 *   followup KR 1..5      → meeting_krN_scheduled ⇄ meeting_krN_pending_schedule
 *   followup KR 6 (final) → final_meeting_scheduled ⇄ final_meeting_pending_schedule
 *
 * Só volta se a empresa ainda está na etapa "agendada" DESTA reunião: se a
 * jornada já andou (ou nunca passou por ali), não mexe. Devolve null quando não
 * há o que mudar.
 */
export function jornadaAposCancelar(
  sessionType: string | null | undefined,
  krNumber: number | null | undefined,
  journeyStatus: string | null | undefined,
): string | null {
  if (!journeyStatus) return null;

  if (sessionType === "devolutiva") {
    return journeyStatus === "devolutiva_scheduled" ? "devolutiva_awaiting_schedule" : null;
  }

  if (sessionType === "followup" && krNumber) {
    if (krNumber === 6) {
      return journeyStatus === "final_meeting_scheduled" ? "final_meeting_pending_schedule" : null;
    }
    if (krNumber >= 1 && krNumber <= 5) {
      return journeyStatus === `meeting_kr${krNumber}_scheduled`
        ? `meeting_kr${krNumber}_pending_schedule`
        : null;
    }
  }

  return null;
}
