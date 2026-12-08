import { describe, it, expect } from "vitest";
import {
  getClassification,
  computeCriterionScore,
  computeDimensionScore,
  computeOverallScore,
  CLASSIFICATION_COLORS,
  CLASSIFICATION_LABELS,
  CLASSIFICATION_BG,
  CLASSIFICATION_TEXT,
  OVERALL_EXPLANATIONS,
} from "../brand-audit-scoring";
import { BRAND_AUDIT_DIMENSIONS } from "@/data/brand-audit-data";
import type {
  BrandCriterion,
  BrandDimension,
  IndicatorAnswers,
  IndicatorScore,
} from "@/types/brand-audit";

// ── Helpers ────────────────────────────────────────────────────────

/** Create a simple criterion with 5 indicators */
function makeCriterion(id: string, weight = 4): BrandCriterion {
  return {
    id,
    name: `Criterion ${id}`,
    weight,
    indicators: [
      { id: `${id}-i1`, label: "Indicator 1" },
      { id: `${id}-i2`, label: "Indicator 2" },
      { id: `${id}-i3`, label: "Indicator 3" },
      { id: `${id}-i4`, label: "Indicator 4" },
      { id: `${id}-i5`, label: "Indicator 5" },
    ],
  };
}

/** Fill all indicators of a criterion with a uniform score */
function fillCriterion(criterion: BrandCriterion, score: IndicatorScore): IndicatorAnswers {
  const answers: IndicatorAnswers = {};
  criterion.indicators.forEach((ind) => {
    answers[ind.id] = score;
  });
  return answers;
}

/** Fill all indicators across all criteria of a dimension */
function fillDimension(dimension: BrandDimension, score: IndicatorScore): IndicatorAnswers {
  const answers: IndicatorAnswers = {};
  dimension.criteria.forEach((c) => {
    c.indicators.forEach((ind) => {
      answers[ind.id] = score;
    });
  });
  return answers;
}

/** Fill all indicators across all dimensions */
function fillAll(dimensions: BrandDimension[], score: IndicatorScore): IndicatorAnswers {
  const answers: IndicatorAnswers = {};
  dimensions.forEach((d) => {
    d.criteria.forEach((c) => {
      c.indicators.forEach((ind) => {
        answers[ind.id] = score;
      });
    });
  });
  return answers;
}

// ═════════════════════════════════════════════════════════════════════
// getClassification
// ═════════════════════════════════════════════════════════════════════

describe("getClassification", () => {
  it("returns REBRANDING for score 1", () => {
    expect(getClassification(1)).toBe("REBRANDING");
  });

  it("returns REBRANDING for score 2", () => {
    expect(getClassification(2)).toBe("REBRANDING");
  });

  it("returns REBRANDING at upper boundary 3", () => {
    expect(getClassification(3)).toBe("REBRANDING");
  });

  it("returns BRAND_UPDATE for score 4", () => {
    expect(getClassification(4)).toBe("BRAND_UPDATE");
  });

  it("returns BRAND_UPDATE for score 5", () => {
    expect(getClassification(5)).toBe("BRAND_UPDATE");
  });

  it("returns BRAND_UPDATE at upper boundary 6", () => {
    expect(getClassification(6)).toBe("BRAND_UPDATE");
  });

  it("returns OK for score 7", () => {
    expect(getClassification(7)).toBe("OK");
  });

  it("returns OK for score 8", () => {
    expect(getClassification(8)).toBe("OK");
  });

  it("returns OK for score 10", () => {
    expect(getClassification(10)).toBe("OK");
  });

  it("returns REBRANDING for fractional 3.0", () => {
    expect(getClassification(3.0)).toBe("REBRANDING");
  });

  it("returns BRAND_UPDATE for fractional 3.1", () => {
    expect(getClassification(3.1)).toBe("BRAND_UPDATE");
  });

  it("returns BRAND_UPDATE for fractional 6.0", () => {
    expect(getClassification(6.0)).toBe("BRAND_UPDATE");
  });

  it("returns OK for fractional 6.1", () => {
    expect(getClassification(6.1)).toBe("OK");
  });
});

// ═════════════════════════════════════════════════════════════════════
// computeCriterionScore
// ═════════════════════════════════════════════════════════════════════

describe("computeCriterionScore", () => {
  const criterion = makeCriterion("test");

  it("returns score 1 (floor) when all indicators are 0", () => {
    const answers = fillCriterion(criterion, 0);
    const result = computeCriterionScore(criterion, answers);
    expect(result.rawSum).toBe(0);
    expect(result.score).toBe(1); // MAX(1, 0) = 1
    expect(result.classification).toBe("REBRANDING");
  });

  it("returns correct sum for all indicators = 1 (partial)", () => {
    const answers = fillCriterion(criterion, 1);
    const result = computeCriterionScore(criterion, answers);
    expect(result.rawSum).toBe(5);
    expect(result.score).toBe(5); // MAX(1, 5) = 5
    expect(result.classification).toBe("BRAND_UPDATE");
  });

  it("returns max score 10 when all indicators = 2 (consistent)", () => {
    const answers = fillCriterion(criterion, 2);
    const result = computeCriterionScore(criterion, answers);
    expect(result.rawSum).toBe(10);
    expect(result.score).toBe(10); // MAX(1, 10) = 10
    expect(result.classification).toBe("OK");
  });

  it("handles mixed scores correctly", () => {
    const answers: IndicatorAnswers = {
      "test-i1": 2,
      "test-i2": 1,
      "test-i3": 0,
      "test-i4": 2,
      "test-i5": 1,
    };
    const result = computeCriterionScore(criterion, answers);
    expect(result.rawSum).toBe(6); // 2+1+0+2+1
    expect(result.score).toBe(6);
    expect(result.classification).toBe("BRAND_UPDATE");
  });

  it("treats missing answers as 0", () => {
    const answers: IndicatorAnswers = {
      "test-i1": 2,
      "test-i2": 2,
      // i3, i4, i5 not answered
    };
    const result = computeCriterionScore(criterion, answers);
    expect(result.rawSum).toBe(4); // 2+2+0+0+0
    expect(result.score).toBe(4);
  });

  it("treats empty answers as 0, clamped to 1", () => {
    const result = computeCriterionScore(criterion, {});
    expect(result.rawSum).toBe(0);
    expect(result.score).toBe(1);
  });

  it("returns correct criterionId", () => {
    const result = computeCriterionScore(criterion, {});
    expect(result.criterionId).toBe("test");
  });

  it("scores boundary at 3 => REBRANDING", () => {
    const answers: IndicatorAnswers = {
      "test-i1": 2,
      "test-i2": 1,
      "test-i3": 0,
      "test-i4": 0,
      "test-i5": 0,
    };
    const result = computeCriterionScore(criterion, answers);
    expect(result.score).toBe(3);
    expect(result.classification).toBe("REBRANDING");
  });

  it("scores boundary at 7 => OK", () => {
    const answers: IndicatorAnswers = {
      "test-i1": 2,
      "test-i2": 2,
      "test-i3": 2,
      "test-i4": 1,
      "test-i5": 0,
    };
    const result = computeCriterionScore(criterion, answers);
    expect(result.score).toBe(7);
    expect(result.classification).toBe("OK");
  });
});

// ═════════════════════════════════════════════════════════════════════
// computeDimensionScore
// ═════════════════════════════════════════════════════════════════════

describe("computeDimensionScore", () => {
  const dimension: BrandDimension = {
    id: "dim-test",
    name: "Test Dimension",
    criteria: [
      makeCriterion("c1", 60),
      makeCriterion("c2", 40),
    ],
    explanations: {
      OK: "ok text",
      BRAND_UPDATE: "update text",
      REBRANDING: "rebrand text",
    },
  };

  it("returns weighted average of criteria scores", () => {
    const answers: IndicatorAnswers = {
      ...fillCriterion(dimension.criteria[0], 2), // score=10, weight=60
      ...fillCriterion(dimension.criteria[1], 0), // score=1, weight=40
    };
    const result = computeDimensionScore(dimension, answers);
    // Weighted avg = (10*60 + 1*40) / 100 = 640/100 = 6.4
    // 6.4 > 6 => OK tier
    expect(result.score).toBe(6.4);
    expect(result.classification).toBe("OK");
  });

  it("returns 1 when all zeros (floor via criterion)", () => {
    const answers = fillDimension(dimension, 0);
    const result = computeDimensionScore(dimension, answers);
    // All criteria score 1 (floor) => weighted avg = (1*60 + 1*40)/100 = 1.0
    expect(result.score).toBe(1);
    expect(result.classification).toBe("REBRANDING");
  });

  it("returns 10 when all indicators are max", () => {
    const answers = fillDimension(dimension, 2);
    const result = computeDimensionScore(dimension, answers);
    expect(result.score).toBe(10);
    expect(result.classification).toBe("OK");
  });

  it("returns correct dimension metadata", () => {
    const result = computeDimensionScore(dimension, {});
    expect(result.dimensionId).toBe("dim-test");
    expect(result.dimensionName).toBe("Test Dimension");
    expect(result.criteriaResults).toHaveLength(2);
  });

  it("handles equal weights correctly", () => {
    const equalDim: BrandDimension = {
      id: "eq",
      name: "Equal",
      criteria: [
        makeCriterion("eq-c1", 50),
        makeCriterion("eq-c2", 50),
      ],
      explanations: { OK: "", BRAND_UPDATE: "", REBRANDING: "" },
    };
    const answers: IndicatorAnswers = {
      ...fillCriterion(equalDim.criteria[0], 2), // score=10
      ...fillCriterion(equalDim.criteria[1], 1), // score=5
    };
    const result = computeDimensionScore(equalDim, answers);
    // (10*50 + 5*50) / 100 = 750/100 = 7.5
    expect(result.score).toBe(7.5);
    expect(result.classification).toBe("OK");
  });
});

// ═════════════════════════════════════════════════════════════════════
// computeOverallScore
// ═════════════════════════════════════════════════════════════════════

describe("computeOverallScore", () => {
  it("returns correct total indicator count from real data", () => {
    const result = computeOverallScore(BRAND_AUDIT_DIMENSIONS, {});
    expect(result.totalIndicators).toBe(125); // 25 criteria * 5 indicators
  });

  it("returns 0 answered when no answers provided", () => {
    const result = computeOverallScore(BRAND_AUDIT_DIMENSIONS, {});
    expect(result.totalIndicatorsAnswered).toBe(0);
    expect(result.isComplete).toBe(false);
  });

  it("returns isComplete true when all indicators answered", () => {
    const answers = fillAll(BRAND_AUDIT_DIMENSIONS, 1);
    const result = computeOverallScore(BRAND_AUDIT_DIMENSIONS, answers);
    expect(result.totalIndicatorsAnswered).toBe(125);
    expect(result.isComplete).toBe(true);
  });

  it("returns score 10 when all indicators are max (2)", () => {
    const answers = fillAll(BRAND_AUDIT_DIMENSIONS, 2);
    const result = computeOverallScore(BRAND_AUDIT_DIMENSIONS, answers);
    expect(result.score).toBe(10);
    expect(result.classification).toBe("OK");
  });

  it("returns clamped score >= 1 when all indicators are 0", () => {
    const answers = fillAll(BRAND_AUDIT_DIMENSIONS, 0);
    const result = computeOverallScore(BRAND_AUDIT_DIMENSIONS, answers);
    expect(result.score).toBeGreaterThanOrEqual(1);
    expect(result.score).toBeLessThanOrEqual(10);
    expect(result.classification).toBe("REBRANDING");
  });

  it("returns score 5 when all indicators are 1 (partial)", () => {
    const answers = fillAll(BRAND_AUDIT_DIMENSIONS, 1);
    const result = computeOverallScore(BRAND_AUDIT_DIMENSIONS, answers);
    expect(result.score).toBe(5);
    expect(result.classification).toBe("BRAND_UPDATE");
  });

  it("returns correct number of dimension results", () => {
    const result = computeOverallScore(BRAND_AUDIT_DIMENSIONS, {});
    expect(result.dimensionResults).toHaveLength(6);
  });

  it("tracks partial answers correctly", () => {
    // Only answer the first dimension's first criterion
    const firstCriterion = BRAND_AUDIT_DIMENSIONS[0].criteria[0];
    const answers = fillCriterion(firstCriterion, 2);
    const result = computeOverallScore(BRAND_AUDIT_DIMENSIONS, answers);
    expect(result.totalIndicatorsAnswered).toBe(5);
    expect(result.isComplete).toBe(false);
  });
});

// ═════════════════════════════════════════════════════════════════════
// Constants and lookup tables
// ═════════════════════════════════════════════════════════════════════

describe("constants", () => {
  it("has colors for all three classifications", () => {
    expect(CLASSIFICATION_COLORS.OK).toBeDefined();
    expect(CLASSIFICATION_COLORS.BRAND_UPDATE).toBeDefined();
    expect(CLASSIFICATION_COLORS.REBRANDING).toBeDefined();
  });

  it("has labels for all three classifications", () => {
    expect(CLASSIFICATION_LABELS.OK).toBe("OK");
    expect(CLASSIFICATION_LABELS.BRAND_UPDATE).toBe("Brand Update");
    expect(CLASSIFICATION_LABELS.REBRANDING).toBe("Rebranding");
  });

  it("has background classes for all three classifications", () => {
    expect(CLASSIFICATION_BG.OK).toContain("bg-");
    expect(CLASSIFICATION_BG.BRAND_UPDATE).toContain("bg-");
    expect(CLASSIFICATION_BG.REBRANDING).toContain("bg-");
  });

  it("has text classes for all three classifications", () => {
    expect(CLASSIFICATION_TEXT.OK).toContain("text-");
    expect(CLASSIFICATION_TEXT.BRAND_UPDATE).toContain("text-");
    expect(CLASSIFICATION_TEXT.REBRANDING).toContain("text-");
  });

  it("has overall explanations for all three classifications", () => {
    expect(OVERALL_EXPLANATIONS.OK).toBeTruthy();
    expect(OVERALL_EXPLANATIONS.BRAND_UPDATE).toBeTruthy();
    expect(OVERALL_EXPLANATIONS.REBRANDING).toBeTruthy();
  });
});

// ═════════════════════════════════════════════════════════════════════
// Data integrity (BRAND_AUDIT_DIMENSIONS)
// ═════════════════════════════════════════════════════════════════════

describe("BRAND_AUDIT_DIMENSIONS data integrity", () => {
  it("has exactly 6 dimensions", () => {
    expect(BRAND_AUDIT_DIMENSIONS).toHaveLength(6);
  });

  it("has exactly 25 criteria total", () => {
    const total = BRAND_AUDIT_DIMENSIONS.reduce((s, d) => s + d.criteria.length, 0);
    expect(total).toBe(25);
  });

  it("has exactly 125 indicators total (25 * 5)", () => {
    const total = BRAND_AUDIT_DIMENSIONS.reduce(
      (s, d) => s + d.criteria.reduce((cs, c) => cs + c.indicators.length, 0),
      0,
    );
    expect(total).toBe(125);
  });

  it("each criterion has exactly 5 indicators", () => {
    BRAND_AUDIT_DIMENSIONS.forEach((dim) => {
      dim.criteria.forEach((c) => {
        expect(c.indicators).toHaveLength(5);
      });
    });
  });

  it("weights sum to 100", () => {
    const totalWeight = BRAND_AUDIT_DIMENSIONS.reduce(
      (s, d) => s + d.criteria.reduce((cs, c) => cs + c.weight, 0),
      0,
    );
    expect(totalWeight).toBeCloseTo(100, 1);
  });

  it("all indicator IDs are unique", () => {
    const ids = new Set<string>();
    BRAND_AUDIT_DIMENSIONS.forEach((d) => {
      d.criteria.forEach((c) => {
        c.indicators.forEach((ind) => {
          expect(ids.has(ind.id)).toBe(false);
          ids.add(ind.id);
        });
      });
    });
    expect(ids.size).toBe(125);
  });

  it("all criterion IDs are unique", () => {
    const ids = new Set<string>();
    BRAND_AUDIT_DIMENSIONS.forEach((d) => {
      d.criteria.forEach((c) => {
        expect(ids.has(c.id)).toBe(false);
        ids.add(c.id);
      });
    });
    expect(ids.size).toBe(25);
  });

  it("all dimension IDs are unique", () => {
    const ids = BRAND_AUDIT_DIMENSIONS.map((d) => d.id);
    expect(new Set(ids).size).toBe(6);
  });

  it("every dimension has explanations for all 3 classifications", () => {
    BRAND_AUDIT_DIMENSIONS.forEach((dim) => {
      expect(dim.explanations.OK).toBeTruthy();
      expect(dim.explanations.BRAND_UPDATE).toBeTruthy();
      expect(dim.explanations.REBRANDING).toBeTruthy();
    });
  });

  it("all criterion weights are positive", () => {
    BRAND_AUDIT_DIMENSIONS.forEach((dim) => {
      dim.criteria.forEach((c) => {
        expect(c.weight).toBeGreaterThan(0);
      });
    });
  });

  it("all indicator labels are non-empty strings", () => {
    BRAND_AUDIT_DIMENSIONS.forEach((dim) => {
      dim.criteria.forEach((c) => {
        c.indicators.forEach((ind) => {
          expect(typeof ind.label).toBe("string");
          expect(ind.label.length).toBeGreaterThan(0);
        });
      });
    });
  });
});
