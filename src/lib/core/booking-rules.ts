/**
 * Regra de antecedência mínima (24h) para bookings no CORE.
 * Aplicada ao booking público do líder, à entrevista do dono e ao
 * reagendamento. Na entrevista do dono e no reagendamento vale também para
 * staff (data mínima = now() + 24h); só a devolutiva ainda isenta staff.
 *
 * Espelhado no Deno edge em `supabase/functions/_shared/booking-rules.ts` —
 * mudar nos dois. Front usa só para UX (esconder slots inelegíveis); o
 * cumprimento da regra é responsabilidade das edge functions.
 */

export const LEADER_MIN_LEAD_TIME_HOURS = 24;

/**
 * `true` quando o slot está mais perto de `now` do que o lead time permite.
 * Data/hora do slot são horário de Brasília (-03:00 fixo), não o fuso do
 * navegador — assim front e edge (que roda em UTC) calculam o mesmo corte.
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
 * Primeiro dia (`yyyy-MM-dd`, calendário de Brasília) que pode ter slot
 * agendável: o dia de now() + lead time. Serve para ancorar o mês do
 * calendário — ler o dia no fuso do navegador abriria o mês seguinte para quem
 * está a leste de Brasília e esconderia slots válidos do fim do mês.
 * Só existe no front (as edges não desenham calendário).
 */
export function earliestBookableDay(
  nowMs: number = Date.now(),
  hours: number = LEADER_MIN_LEAD_TIME_HOURS,
): string {
  const cutoff = nowMs + hours * 60 * 60 * 1000;
  return new Date(cutoff - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Carência da devolutiva: 15 dias entre o fim da Imersão e a DATA DA REUNIÃO.
 *
 * A carência é tempo de trabalho da consultoria, não uma espera do cliente:
 * são os 15 dias para conferir os documentos enviados e validar o Diagnóstico
 * gerado antes de apresentá-lo. Por isso ela restringe QUANDO a reunião pode
 * acontecer, e não quando o cliente pode marcá-la — ele agenda assim que a
 * Imersão fecha, escolhendo entre as datas já liberadas.
 *
 * Sign-off no dia 1 ⇒ a primeira data ofertada é o dia 16.
 *
 * A âncora é `cycles.imersao_docs_validated_at` — o sign-off do consultor,
 * que é justamente o que faz a fase avançar. Antes disso a Imersão não
 * terminou; usar a data da entrevista do dono adiantaria o relógio para um
 * ciclo cujos documentos ainda estão chegando.
 *
 * Espelha o `MIN_DAYS_AFTER_INSIGHT_360` da devolutiva do Vanguard
 * (`src/hooks/useAggregatedAvailability.tsx`).
 */
export const DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO = 15;

/**
 * Primeira data em que a devolutiva pode acontecer. `null` quando a Imersão
 * não fechou (sem sign-off não há de onde contar).
 */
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
 * gcal-busy.ts) — o Brasil não tem horário de verão desde 2019. Nem local nem
 * UTC servem: no fuso do processo o mesmo sign-off dá dias diferentes para o
 * navegador do cliente, o CI (UTC) e o edge runtime (UTC) — e aí a tela
 * ofereceria uma data que o servidor recusa.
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
 * Sem âncora devolve false: um ciclo sem sign-off não tem Imersão concluída,
 * e liberar por ausência de dado seria o pior default possível.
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
