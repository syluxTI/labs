// Faixas de faturamento mensal (REVENUE_BRACKETS) → ponto médio numérico.
//
// shared.companies.current_monthly_revenue é NUMERIC; os formulários coletam
// um rótulo categórico (mesma lista de src/components/maestro/
// enrollment-form-helpers.tsx). A conversão para ponto médio foi decidida no
// BRL-223 Fase 2b (a faixa aberta final usa o piso). Mantenha este mapa em
// sincronia com o frontend (revenueBracketToNumeric / numericToRevenueBracket).

export const REVENUE_BRACKET_MIDPOINTS: Record<string, number> = {
  "Até R$ 10 mil": 5000,
  "R$ 10 mil – R$ 30 mil": 20000,
  "R$ 30 mil – R$ 50 mil": 40000,
  "R$ 50 mil – R$ 100 mil": 75000,
  "R$ 100 mil – R$ 250 mil": 175000,
  "R$ 250 mil – R$ 500 mil": 375000,
  "R$ 500 mil – R$ 1 milhão": 750000,
  "R$ 1 milhão – R$ 5 milhões": 3000000,
  "Acima de R$ 5 milhões": 5000000,
};

/** Converte o rótulo de faixa em ponto médio numérico; null se desconhecido. */
export function revenueBracketToNumeric(label: unknown): number | null {
  if (typeof label !== "string") return null;
  return REVENUE_BRACKET_MIDPOINTS[label.trim()] ?? null;
}
