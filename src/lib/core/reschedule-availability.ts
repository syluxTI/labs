/**
 * De quem é a agenda que a tela de reagendamento do CORE deve oferecer.
 *
 * O CORE tem duas disponibilidades e elas NÃO são intercambiáveis:
 *   - agenda do HOST (`core.compute_host_availability`) — a de uma pessoa;
 *   - pool das consultoras (`core.compute_cs_pool_availability`) — quem pode
 *     receber a entrevista do dono na redistribuição por carga.
 *
 * A regra que decide é o backend: `core-reschedule-meeting` só redistribui o
 * host quando `kind === 'entrevista_dono'` (e sem `new_consultant_user_id`).
 * Todos os outros kinds mantêm `consultant_user_id`, então a agenda que vale
 * é a do próprio host.
 *
 * Escolher errado aqui NÃO gera erro: a tela simplesmente oferece os horários
 * de outra pessoa — esconde horário livre do host e oferece horário em que ele
 * já está ocupado. Foi o bug do PR #183 (entrevista de líder do CS sumindo
 * porque uma consultora estava ocupada no mesmo slot).
 */

/** Kinds cujo host é reatribuído no reagendamento — só esses usam o pool. */
export const HOST_REDISTRIBUTED_KINDS = ["entrevista_dono"] as const;

export interface MeetingHostRef {
  kind: string;
  consultant_user_id: string | null;
}

/**
 * Retorna o `host_user_id` que a busca de disponibilidade deve usar, ou
 * `null` para cair no pool (entrevista do dono, ou reunião ainda carregando).
 */
export function availabilityHostForMeeting(
  meeting: MeetingHostRef | null | undefined,
): string | null {
  if (!meeting) return null;
  if ((HOST_REDISTRIBUTED_KINDS as readonly string[]).includes(meeting.kind)) {
    return null;
  }
  return meeting.consultant_user_id ?? null;
}
