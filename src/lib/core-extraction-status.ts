/**
 * Estado da extração de entrevista (`core.meetings.extraction_status`) e a
 * regra de "corrida morta".
 *
 * `processing` é um estado otimista: `core-extract-interview` carimba antes de
 * chamar a IA e só reescreve no fim. Se o worker morre no meio (wall-clock do
 * edge runtime estourado, deploy no meio da corrida), a linha fica `processing`
 * para sempre — e como todo caminho de retry pula `processing` pra não
 * disparar duas extrações ao mesmo tempo, ninguém a recupera.
 *
 * A saída é olhar o relógio: `extraction_started_at` diz quando a corrida
 * começou. Passado o teto de wall-clock com folga, um `processing` não é mais
 * "rodando", é "morreu". Aí o botão volta e o poller volta a pegar a linha.
 *
 * O mesmo limite vive nas edge functions (`_shared/core-extraction-status.ts`)
 * — Deno não importa de `src/`, então são duas cópias que precisam andar
 * juntas.
 */

/**
 * Depois de quanto tempo um `processing` é considerado corrida morta.
 *
 * O teto de wall-clock de uma edge function é 400s (~6,7 min); a extração roda
 * em background (`EdgeRuntime.waitUntil`) e pode usar quase tudo isso em duas
 * passadas de IA. 10 min dá margem confortável em cima do pior caso legítimo,
 * então não existe janela em que a UI ofereça re-extrair enquanto uma corrida
 * de verdade ainda está viva.
 */
export const CORE_EXTRACTION_STALE_MS = 10 * 60 * 1000;

/** Intervalo de refetch enquanto a extração roda — a resposta da função volta
 * na hora (background task), então a UI precisa reconsultar pra ver o fim. */
export const CORE_EXTRACTION_POLL_MS = 15_000;

/**
 * `processing` que passou do limite — corrida que morreu sem gravar `failed`.
 *
 * `startedAt` nulo conta como travado: são as linhas anteriores à coluna
 * `extraction_started_at`, todas de corridas que já terminaram.
 */
export function isExtractionStale(
  status: string | null | undefined,
  startedAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (status !== "processing") return false;
  if (!startedAt) return true;
  const started = new Date(startedAt).getTime();
  if (Number.isNaN(started)) return true;
  return now - started > CORE_EXTRACTION_STALE_MS;
}

/** Há uma extração viva rodando agora? (`processing` dentro do prazo.) */
export function isExtractionRunning(
  status: string | null | undefined,
  startedAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  return status === "processing" && !isExtractionStale(status, startedAt, now);
}
