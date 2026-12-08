/**
 * Regra de antecedência mínima (24h) para bookings no CORE.
 * Usada por:
 *   - booking público do líder (`core-get-booking` + `core-book-leader-interview`);
 *   - entrevista do dono (`core-get-cs-availability` + `core-book-dono-interview`);
 *   - reagendamento (`core-get-cs-availability` modos HOST/POOL +
 *     `core-reschedule-meeting`).
 * Na entrevista do dono e no reagendamento a regra vale também para staff
 * (a data mínima é sempre now() + 24h). Só a devolutiva ainda isenta staff.
 *
 * Espelhado no front em `src/lib/core/booking-rules.ts` — mudar nos dois.
 * Defesa em camadas: a availability filtra slots antes de enviar; a edge de
 * booking/reschedule re-valida na confirmação (anti-tamper).
 */

export const LEADER_MIN_LEAD_TIME_HOURS = 24;

/**
 * Retorna `true` quando o slot está MAIS PRÓXIMO de `now` do que o lead time
 * mínimo permite — ou seja, deve ser bloqueado/escondido.
 *
 * Data (`YYYY-MM-DD`) + hora (`HH:MM` ou `HH:MM:SS`) são horário de Brasília,
 * com -03:00 fixo (como `slotIsoBrazil` em gcal-busy.ts; sem horário de verão
 * desde 2019). Não dá para confiar no fuso do processo: o edge runtime roda em
 * UTC e o navegador em -03:00, e com `new Date("YYYY-MM-DDTHH:MM")` os dois
 * discordavam em 3h — o front oferecia um slot a 25h e o servidor o recusava.
 */
export function isSlotWithinLeadTime(
  sessionDate: string,
  startTime: string,
  nowMs: number = Date.now(),
  hours: number = LEADER_MIN_LEAD_TIME_HOURS,
): boolean {
  return slotStartMs(sessionDate, startTime) - nowMs < hours * 60 * 60 * 1000;
}

/** Instante (ms) do início do slot, lido como horário de Brasília. */
export function slotStartMs(sessionDate: string, startTime: string): number {
  const t = /^\d{2}:\d{2}$/.test(startTime) ? `${startTime}:00` : startTime;
  return new Date(`${sessionDate}T${t}-03:00`).getTime();
}

/**
 * Carência da devolutiva: 15 dias entre o fim da Imersão e a DATA DA REUNIÃO.
 *
 * São os 15 dias em que a consultoria confere os documentos e valida o
 * Diagnóstico antes de apresentá-lo — trabalho nosso, não espera do cliente.
 * Por isso a regra limita quando a reunião pode acontecer, e não quando pode
 * ser marcada: cumprido o gate, o cliente agenda na hora, escolhendo entre as
 * datas já liberadas. Sign-off no dia 1 ⇒ primeira data possível é o dia 16.
 *
 * Âncora: `cycles.imersao_docs_validated_at`, o sign-off do consultor — é ele
 * que faz a fase avançar. Espelhado em `src/lib/core/booking-rules.ts`.
 */
export const DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO = 15;

export function devolutivaUnlockDate(
  imersaoValidatedAt: string | null | undefined,
  days: number = DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO,
): Date | null {
  if (!imersaoValidatedAt) return null;
  const base = new Date(imersaoValidatedAt);
  if (Number.isNaN(base.getTime())) return null;
  const unlock = new Date(base.getTime());
  unlock.setDate(unlock.getDate() + days);
  return unlock;
}

/**
 * Dia de calendário BRASILEIRO de um instante, `yyyy-MM-dd`.
 *
 * -03:00 fixo, como o resto do booking do CORE (`slotIsoBrazil` em
 * gcal-busy.ts) — o Brasil não tem horário de verão desde 2019. Sem isto o
 * servidor leria o dia em UTC e discordaria do navegador do cliente por um
 * dia sempre que o sign-off cair depois das 21h.
 */
function brazilDay(d: Date): string {
  return new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** `yyyy-MM-dd` da primeira data em que a devolutiva pode acontecer. */
export function devolutivaEarliestDate(
  imersaoValidatedAt: string | null | undefined,
  days: number = DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO,
): string | null {
  const unlock = devolutivaUnlockDate(imersaoValidatedAt, days);
  return unlock ? brazilDay(unlock) : null;
}

/**
 * A reunião pode cair nesta data? Compara DIA com DIA — a hora do sign-off
 * não encurta nem alonga a carência.
 *
 * Sem âncora devolve false: ciclo sem sign-off não concluiu a Imersão, e
 * liberar por ausência de dado seria o pior default possível.
 */
export function isDevolutivaDateAllowed(
  imersaoValidatedAt: string | null | undefined,
  sessionDate: string,
  days: number = DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO,
): boolean {
  const earliest = devolutivaEarliestDate(imersaoValidatedAt, days);
  if (!earliest) return false;
  return sessionDate >= earliest;
}
