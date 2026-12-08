export type BrandClassification = "REBRANDING" | "BRAND_UPDATE" | "OK";

export type IndicatorScore = 0 | 1 | 2;

export interface BrandIndicator {
  id: string;
  label: string;
}

export interface BrandCriterion {
  id: string;
  name: string;
  weight: number;
  indicators: [BrandIndicator, BrandIndicator, BrandIndicator, BrandIndicator, BrandIndicator];
}

export interface BrandDimension {
  id: string;
  name: string;
  criteria: BrandCriterion[];
  explanations: Record<BrandClassification, string>;
}

export type IndicatorAnswers = Record<string, IndicatorScore | undefined>;

export interface CriterionResult {
  criterionId: string;
  rawSum: number;
  score: number;
  classification: BrandClassification;
}

export interface DimensionResult {
  dimensionId: string;
  dimensionName: string;
  score: number;
  classification: BrandClassification;
  criteriaResults: CriterionResult[];
}

export interface OverallResult {
  score: number;
  classification: BrandClassification;
  dimensionResults: DimensionResult[];
  totalIndicatorsAnswered: number;
  totalIndicators: number;
  isComplete: boolean;
}

// ── AI Report Types ──────────────────────────────────────────────

export interface AiRecommendation {
  title: string;
  description: string;
  priority: "high" | "medium" | "low";
  impact: string;
}

export interface AiDimensionAnalysis {
  dimension_id: string;
  dimension_name: string;
  specialist_title: string;
  score: number;
  classification: BrandClassification;
  analysis: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: AiRecommendation[];
}

export interface AiCrossDimensionInsight {
  title: string;
  dimensions_involved: string[];
  description: string;
  risk_level: "high" | "medium" | "low";
}

export interface AiActionItem {
  action: string;
  dimension: string;
  criterion: string;
  expected_impact: string;
  effort: "low" | "medium" | "high";
  timeline: string;
}

export interface AiQuickWin {
  title: string;
  indicator_ref: string;
  current_score: number;
  description: string;
}

// ── Urgency Ranking Types ────────────────────────────────────────

export interface AiUrgencySolution {
  title: string;
  description: string;
  reference_url?: string;
  tool_suggestion?: string;
}

export interface AiUrgencyItem {
  rank: number;
  dimension: string;
  criterion: string;
  score: number;
  urgency_level: "critical" | "high" | "medium";
  justification: string;
  solution: AiUrgencySolution;
}

export interface AiKeyTerm {
  term: string;
  definition: string;
}

export interface AiUrgencyRanking {
  title: string;
  description: string;
  items: AiUrgencyItem[];
  strategic_insight: string;
  key_terms: AiKeyTerm[];
}

// ── Implementation Timeline Types ───────────────────────────────

export interface AiTimelineDeliverable {
  title: string;
  description: string;
  reference_url?: string;
}

export interface AiTimelinePhase {
  phase: number;
  name: string;
  period: string;
  focus: string;
  deliverables: AiTimelineDeliverable[];
}

export interface AiImplementationTimeline {
  title: string;
  description: string;
  total_duration: string;
  phases: AiTimelinePhase[];
  key_terms: AiKeyTerm[];
}

// ── Strategic Conclusion Types ──────────────────────────────────

export interface AiStrategicDirective {
  title: string;
  description: string;
  expected_outcome: string;
}

export interface AiStrategicConclusion {
  title: string;
  description: string;
  directives: AiStrategicDirective[];
  expected_result: string;
  final_recommendation: string;
  key_terms: AiKeyTerm[];
}

// ── Logo Analysis Types ─────────────────────────────────────────

export interface AiLogoCriterionAnalysis {
  criterion: string;
  finding: string;
  recommendation: string;
  rating: "strong" | "adequate" | "weak";
}

export interface AiLogoAnalysis {
  overall_assessment: string;
  criteria: AiLogoCriterionAnalysis[];
  positioning_coherence: string;
}

export interface BrandAuditAiReport {
  executive_summary: {
    title: string;
    overall_assessment: string;
    key_findings: string[];
    classification: BrandClassification;
    classification_justification: string;
  };
  dimensions: AiDimensionAnalysis[];
  cross_dimension_insights: AiCrossDimensionInsight[];
  action_plan: {
    immediate: AiActionItem[];
    short_term: AiActionItem[];
    medium_term: AiActionItem[];
  };
  quick_wins: AiQuickWin[];
  urgency_ranking?: AiUrgencyRanking;
  implementation_timeline?: AiImplementationTimeline;
  strategic_conclusion?: AiStrategicConclusion;
  logo_analysis?: AiLogoAnalysis;
}

export interface BrandAuditAiInsights {
  version: number;
  generated_at: string;
  model: string;
  report: BrandAuditAiReport;
}

// ── Session (DB row) ─────────────────────────────────────────────

export type AiStatus = "pending" | "generating" | "completed" | "failed";

export interface BrandAuditSession {
  id: string;
  company_id: string;
  user_id: string;
  website_url: string | null;
  logo_storage_path: string | null;
  segment: string | null;
  main_product: string | null;
  answers: IndicatorAnswers;
  overall_score: number | null;
  overall_classification: BrandClassification | null;
  dimension_results: DimensionResult[] | null;
  ai_insights: BrandAuditAiInsights | null;
  ai_status: AiStatus;
  ai_error: string | null;
  created_at: string;
  updated_at: string;
}

// ── Wizard Step ──────────────────────────────────────────────────

export type BrandAuditStep =
  | "intro"
  | "brand_access"
  | "segment"
  | "product"
  | "questionnaire"
  | "generating"
  | "report"
  | "error";
