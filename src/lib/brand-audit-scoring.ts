import type {
  BrandClassification,
  BrandCriterion,
  BrandDimension,
  CriterionResult,
  DimensionResult,
  IndicatorAnswers,
  OverallResult,
} from "@/types/brand-audit";

export const CLASSIFICATION_COLORS: Record<BrandClassification, string> = {
  REBRANDING: "#93000E",
  BRAND_UPDATE: "#686868",
  OK: "#686868",
};

export const CLASSIFICATION_LABELS: Record<BrandClassification, string> = {
  REBRANDING: "Rebranding",
  BRAND_UPDATE: "Brand Update",
  OK: "OK",
};

export const CLASSIFICATION_BG: Record<BrandClassification, string> = {
  REBRANDING: "bg-[#93000E]/10",
  BRAND_UPDATE: "bg-[#686868]/10",
  OK: "bg-[#686868]/10",
};

export const CLASSIFICATION_TEXT: Record<BrandClassification, string> = {
  REBRANDING: "text-[#93000E]",
  BRAND_UPDATE: "text-[#686868]",
  OK: "text-[#686868]",
};

export function getClassification(score: number): BrandClassification {
  if (score <= 3) return "REBRANDING";
  if (score <= 6) return "BRAND_UPDATE";
  return "OK";
}

export function computeCriterionScore(
  criterion: BrandCriterion,
  answers: IndicatorAnswers,
): CriterionResult {
  const rawSum = criterion.indicators.reduce((sum, ind) => {
    const val = answers[ind.id];
    return sum + (val ?? 0);
  }, 0);
  const score = Math.max(1, rawSum);
  return {
    criterionId: criterion.id,
    rawSum,
    score,
    classification: getClassification(score),
  };
}

export function computeDimensionScore(
  dimension: BrandDimension,
  answers: IndicatorAnswers,
): DimensionResult {
  const criteriaResults = dimension.criteria.map((c) =>
    computeCriterionScore(c, answers),
  );
  const totalWeight = dimension.criteria.reduce((s, c) => s + c.weight, 0);
  const weightedSum = criteriaResults.reduce(
    (s, r, i) => s + r.score * dimension.criteria[i].weight,
    0,
  );
  const score = totalWeight > 0 ? weightedSum / totalWeight : 1;
  return {
    dimensionId: dimension.id,
    dimensionName: dimension.name,
    score: Math.round(score * 10) / 10,
    classification: getClassification(score),
    criteriaResults,
  };
}

export function computeOverallScore(
  dimensions: BrandDimension[],
  answers: IndicatorAnswers,
): OverallResult {
  const totalIndicators = dimensions.reduce(
    (s, d) => s + d.criteria.length * 5,
    0,
  );
  const answeredCount = Object.values(answers).filter(
    (v) => v !== undefined,
  ).length;

  const dimensionResults = dimensions.map((d) =>
    computeDimensionScore(d, answers),
  );

  const weightedTotal = dimensionResults.reduce((sum, dr, di) => {
    return (
      sum +
      dr.criteriaResults.reduce((s, cr, ci) => {
        return s + cr.score * dimensions[di].criteria[ci].weight;
      }, 0)
    );
  }, 0);

  const overallScore = weightedTotal / 100;
  const clamped = Math.max(1, Math.min(10, Math.round(overallScore * 10) / 10));

  return {
    score: clamped,
    classification: getClassification(clamped),
    dimensionResults,
    totalIndicatorsAnswered: answeredCount,
    totalIndicators,
    isComplete: answeredCount === totalIndicators,
  };
}

export const OVERALL_EXPLANATIONS: Record<BrandClassification, string> = {
  REBRANDING:
    "A marca precisa de reconstrução fundamental em múltiplas dimensões. Priorize a estratégia central antes de investir em execução.",
  BRAND_UPDATE:
    "A marca tem fundações, mas precisa de atualizações significativas para alcançar consistência e diferenciação no mercado.",
  OK:
    "A marca está bem estruturada. Foque em otimização contínua, validação com dados e escala dos pontos fortes.",
};
