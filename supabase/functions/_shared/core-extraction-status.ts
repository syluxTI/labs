/**
 * Cópia Deno de `src/lib/core-extraction-status.ts` — a regra de "corrida
 * morta" da extração de entrevista. Edge functions não importam de `src/`,
 * então as duas precisam andar juntas; se mudar o limite aqui, mude lá.
 *
 * Contexto: `extraction_status='processing'` é carimbado antes da chamada de
 * IA. Worker morto no meio (wall-clock estourado) deixa a linha travada pra
 * sempre, porque todo retry pula `processing`. `extraction_started_at` dá o
 * relógio que separa "rodando" de "morreu".
 */

/** Ver `CORE_EXTRACTION_STALE_MS` em src/lib/core-extraction-status.ts. */
export const CORE_EXTRACTION_STALE_MS = 10 * 60 * 1000;

/** Corte ISO pra usar em filtros PostgREST: `processing` iniciado antes disto
 * é corrida morta. */
export function staleCutoffIso(now: number = Date.now()): string {
  return new Date(now - CORE_EXTRACTION_STALE_MS).toISOString();
}

/**
 * Filtro PostgREST (`.or(...)`) que casa as linhas elegíveis a (re)extração:
 * `pending`, `failed`, e `processing` de corrida morta — incluindo o
 * `processing` sem `extraction_started_at`, que é sempre anterior ao código
 * que passou a carimbar a coluna.
 */
export function extractableStatusFilter(now: number = Date.now()): string {
  return [
    "extraction_status.is.null",
    "extraction_status.in.(pending,failed)",
    "and(extraction_status.eq.processing,extraction_started_at.is.null)",
    // Timestamp entre aspas: dentro de `and(...)` o PostgREST trata `,` `.`
    // `(` `)` como sintaxe, e aspas tiram qualquer ambiguidade do valor.
    `and(extraction_status.eq.processing,extraction_started_at.lt."${staleCutoffIso(now)}")`,
  ].join(",");
}

/** Uma extração viva está rodando agora nesta linha? */
export function isExtractionRunning(
  status: string | null | undefined,
  startedAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (status !== "processing") return false;
  if (!startedAt) return false;
  const started = new Date(startedAt).getTime();
  if (Number.isNaN(started)) return false;
  return now - started <= CORE_EXTRACTION_STALE_MS;
}
