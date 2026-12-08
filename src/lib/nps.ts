/**
 * Cálculo de NPS — definição única da empresa (BRL-279).
 *
 * NPS = (promotores − detratores) / (promotores + detratores) × 100
 *
 * Os neutros ficam TOTALMENTE fora do cálculo (fora do denominador também).
 * Atenção: isso difere do NPS padrão de mercado (Bain/Reichheld), que divide
 * pelo total de respostas — a definição aqui é decisão de negócio (BRL-279).
 *
 * Thresholds (escala 0–10): promotor ≥ 9 · neutro 7–8 · detrator ≤ 6.
 */

/**
 * Mínimo de respostas para publicar um NPS como número.
 *
 * Com 1 resposta o NPS só pode valer 100, 0 ou −100 — o que faz uma única nota 6
 * virar "−100" e parecer catástrofe ao lado de quem tem 20 respostas. Abaixo desse
 * mínimo os call sites mostram as notas cruas em vez de um índice fechado.
 */
export const NPS_MIN_SAMPLE = 3;

export function hasEnoughNpsSample(total: number): boolean {
  return total >= NPS_MIN_SAMPLE;
}

export type NpsCategory = "promoter" | "neutral" | "detractor";

export function classifyNpsScore(score: number): NpsCategory {
  if (score >= 9) return "promoter";
  if (score >= 7) return "neutral";
  return "detractor";
}

/**
 * NPS a partir de contagens já classificadas.
 * - `total === 0` (sem respostas) → null (call sites exibem "–")
 * - só neutros (P+D = 0, mas há respostas) → 0
 */
export function npsFromCounts(
  promoters: number,
  detractors: number,
  total: number,
): number | null {
  if (total === 0) return null;
  const base = promoters + detractors;
  if (base === 0) return 0;
  return Math.round(((promoters - detractors) / base) * 100);
}

/** NPS a partir das notas cruas (0–10). */
export function computeNps(scores: number[]): number | null {
  const promoters = scores.filter((s) => s >= 9).length;
  const detractors = scores.filter((s) => s <= 6).length;
  return npsFromCounts(promoters, detractors, scores.length);
}
