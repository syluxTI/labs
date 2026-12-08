import { Button } from "@/components/ui/button";
import { ClassificationBadge } from "./ClassificationBadge";
import {
  CLASSIFICATION_COLORS,
  CLASSIFICATION_LABELS,
  OVERALL_EXPLANATIONS,
} from "@/lib/brand-audit-scoring";
import {
  ArrowLeft,
  Download,
  Loader2,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
  Zap,
  Lightbulb,
  Calendar,
  CheckCircle2,
  Image as ImageIcon,
  BarChart3,
  Clock,
  Flag,
  ExternalLink,
  Info,
  UserCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import type {
  BrandDimension,
  OverallResult,
  BrandClassification,
  BrandAuditAiInsights,
  AiKeyTerm,
} from "@/types/brand-audit";
import vanguardLogo from "@/assets/vanguard-product-logo.png";
import brlLogo from "@/assets/brl-educacao.png";

// ── Constants ────────────────────────────────────────────────────

interface BrandAuditReportProps {
  dimensions: BrandDimension[];
  result: OverallResult;
  aiInsights?: BrandAuditAiInsights | null;
  onBack: () => void;
  onDownloadPdf: () => void;
  downloadingPdf: boolean;
}

const TIER_ORDER: BrandClassification[] = ["OK", "BRAND_UPDATE", "REBRANDING"];

const TIER_ICONS: Record<BrandClassification, typeof TrendingUp> = {
  OK: TrendingUp,
  BRAND_UPDATE: RefreshCw,
  REBRANDING: AlertTriangle,
};

const PRIORITY_COLORS = {
  high: "text-[var(--ba-bordeaux)] bg-[var(--ba-bordeaux)]/10",
  medium: "text-[var(--ba-text-light)] bg-[var(--ba-text-light)]/10",
  low: "text-[var(--ba-text-light)] bg-[var(--ba-text-light)]/10",
};

const URGENCY_COLORS = {
  critical: { bar: "bg-[var(--ba-bordeaux)]", text: "text-[var(--ba-bordeaux)]", badge: "text-[var(--ba-bordeaux)] bg-[var(--ba-bordeaux)]/10", label: "Crítico" },
  high: { bar: "bg-[var(--ba-text-light)]", text: "text-[var(--ba-text-light)]", badge: "text-[var(--ba-text-light)] bg-[var(--ba-text-light)]/10", label: "Alta" },
  medium: { bar: "bg-[var(--ba-text-light)]", text: "text-[var(--ba-text-light)]", badge: "text-[var(--ba-text-light)] bg-[var(--ba-text-light)]/10", label: "Média" },
};

const PHASE_COLORS = ["#93000E", "#686868", "#93000E", "#686868", "#93000E"];
const GANTT_COLORS = ["#93000E", "#686868", "#93000E", "#686868", "#93000E"];

// ── Small reusable components ────────────────────────────────────

function KeyTermsBar({ terms }: { terms?: AiKeyTerm[] }) {
  if (!terms || terms.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 pt-3 border-t border-[var(--ba-border)] mt-4">
      {terms.map((t, i) => (
        <HoverCard key={i} openDelay={150} closeDelay={100}>
          <HoverCardTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-1 rounded-full border border-[var(--ba-border)] bg-[var(--ba-bordeaux-tint)] text-[var(--ba-text-med)] hover:bg-[var(--ba-bordeaux)]/10 hover:text-[var(--ba-bordeaux)] transition-colors cursor-help"
            >
              <Info className="w-2.5 h-2.5" />
              {t.term}
            </button>
          </HoverCardTrigger>
          <HoverCardContent className="w-72 text-xs font-sora" side="top">
            <p className="font-semibold mb-1">{t.term}</p>
            <p className="text-muted-foreground leading-relaxed">{t.definition}</p>
          </HoverCardContent>
        </HoverCard>
      ))}
    </div>
  );
}

function SourceLink({ url, label }: { url?: string; label?: string }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-[10px] text-[var(--ba-bordeaux)] hover:underline mt-1"
    >
      <ExternalLink className="w-2.5 h-2.5" />
      {label || "Ver recurso"}
    </a>
  );
}

/** Bordeaux-themed section wrapper — replaces Card for each report section */
function SectionSlide({
  title,
  subtitle,
  icon: Icon,
  children,
  delay = 0,
}: {
  title: string;
  subtitle?: string;
  icon?: typeof TrendingUp;
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay }}
      className="rounded-xl overflow-hidden border border-[var(--ba-border)] bg-white shadow-sm"
    >
      {/* Bordeaux header band */}
      <div className="bg-[var(--ba-bordeaux)] px-6 py-4 flex items-center gap-3">
        {Icon && <Icon className="w-5 h-5 text-white/70 shrink-0" />}
        <div>
          <h2 className="text-white font-bold text-base leading-tight">{title}</h2>
          {subtitle && <p className="text-white/50 text-xs mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {/* Content with thin bordeaux left strip */}
      <div className="border-l-[3px] border-[var(--ba-bordeaux)] p-6">{children}</div>
    </motion.section>
  );
}

/** Bordeaux left-border callout box (matches PDF's s.callout) */
function Callout({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={cn(
        "border-l-[3px] border-[var(--ba-bordeaux)] bg-[var(--ba-bordeaux-tint)] rounded-sm p-4",
        className,
      )}
      style={style}
    >
      {children}
    </div>
  );
}

// ── CSS Bar Charts (replacing Recharts) ──────────────────────────

/** Horizontal bars for dimension overview — animated with Framer Motion */
function DimensionBarsWeb({
  results,
}: {
  results: OverallResult["dimensionResults"];
}) {
  return (
    <div className="space-y-3">
      {results.map((dr, i) => {
        const color = CLASSIFICATION_COLORS[dr.classification];
        const pct = Math.max(5, (dr.score / 10) * 100);
        return (
          <div key={dr.dimensionId} className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[var(--ba-text-med)] w-[140px] sm:w-[180px] shrink-0 truncate">
              {dr.dimensionName}
            </span>
            <div className="flex-1 h-6 bg-[#efefef] rounded relative overflow-hidden">
              <motion.div
                className="h-full rounded"
                style={{ backgroundColor: color }}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.7, delay: 0.15 + i * 0.08, ease: "easeOut" }}
              />
            </div>
            <span className="text-sm font-bold tabular-nums w-10 text-right" style={{ color }}>
              {dr.score.toFixed(1)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Horizontal bars for criteria within a dimension */
function CriteriaBarsWeb({
  criteria,
  criteriaResults,
}: {
  criteria: BrandDimension["criteria"];
  criteriaResults: OverallResult["dimensionResults"][0]["criteriaResults"];
}) {
  return (
    <div className="space-y-2">
      {criteriaResults.map((cr, i) => {
        const color = CLASSIFICATION_COLORS[cr.classification];
        const pct = Math.max(5, (cr.score / 10) * 100);
        return (
          <div key={cr.criterionId} className="flex items-center gap-3">
            <span className="text-[11px] text-[var(--ba-text-med)] w-[140px] sm:w-[180px] shrink-0 truncate">
              {criteria[i]?.name}
            </span>
            <div className="flex-1 h-4 bg-[#efefef] rounded relative overflow-hidden">
              <motion.div
                className="h-full rounded"
                style={{ backgroundColor: color }}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.6, delay: 0.1 + i * 0.06, ease: "easeOut" }}
              />
            </div>
            <span className="text-xs font-bold tabular-nums w-8 text-right" style={{ color }}>
              {cr.score}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Ranking bars with gap values INSIDE the bar (matches PDF's RankingBars) */
function RankingBarsWeb({
  items,
}: {
  items: Array<{ area: string; indice: number }>;
}) {
  const maxVal = Math.max(...items.map((p) => p.indice), 1);
  return (
    <div className="space-y-3">
      {items.map((item, i) => {
        const pct = Math.max(8, (item.indice / maxVal) * 100);
        const color = GANTT_COLORS[i % GANTT_COLORS.length];
        return (
          <div key={i} className="flex items-center gap-3">
            <span className="text-xs text-[var(--ba-text-dark)] w-[140px] sm:w-[180px] shrink-0 truncate text-right">
              {item.area}
            </span>
            <div className="flex-1 h-8 bg-[#e8e8e8] rounded relative overflow-hidden">
              <motion.div
                className="h-full rounded flex items-center justify-end pr-2"
                style={{ backgroundColor: color }}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.7, delay: 0.1 + i * 0.08, ease: "easeOut" }}
              >
                <span className="text-white text-xs font-bold tabular-nums">
                  {item.indice.toFixed(1).replace(".", ",")}
                </span>
              </motion.div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** CSS Gantt chart for implementation timeline */
function GanttTimelineWeb({
  phases,
  totalDuration,
}: {
  phases: Array<{ phase: number; name: string; period: string; focus: string }>;
  totalDuration?: string;
}) {
  const parseMonths = (periodo: string): [number, number] => {
    const nums = periodo.match(/\d+/g);
    if (nums && nums.length >= 2) return [parseInt(nums[0]), parseInt(nums[nums.length - 1])];
    if (nums && nums.length === 1) return [parseInt(nums[0]), parseInt(nums[0])];
    return [1, 1];
  };

  const maxEnd = Math.max(...phases.map((f) => parseMonths(f.period)[1]));
  const totalM = maxEnd + 1;

  return (
    <div className="space-y-4">
      <p className="text-xs font-bold text-[var(--ba-text-dark)] text-center">
        Cronograma de Implementação{totalDuration ? ` — ${totalDuration}` : ""}
      </p>

      <div className="relative">
        {/* Month markers */}
        <div className="flex mb-1">
          <div className="w-[140px] sm:w-[160px] shrink-0" />
          <div className="flex-1 flex">
            {Array.from({ length: totalM + 1 }, (_, m) => (
              <div
                key={m}
                className="text-[10px] text-[var(--ba-text-light)] text-center"
                style={{ width: `${100 / (totalM + 1)}%` }}
              >
                M{m}
              </div>
            ))}
          </div>
        </div>

        {/* Bars */}
        {[...phases].reverse().map((fase, ri) => {
          const [startM, endM] = parseMonths(fase.period);
          const leftPct = (startM / totalM) * 100;
          const widthPct = Math.max(((endM - startM + 1) / totalM) * 100, 5);
          const color = GANTT_COLORS[(phases.length - 1 - ri) % GANTT_COLORS.length];
          return (
            <div key={fase.phase} className="flex items-center mb-2">
              <span className="text-[11px] text-[var(--ba-text-dark)] w-[140px] sm:w-[160px] shrink-0 truncate text-right pr-3">
                {fase.name}
              </span>
              <div className="flex-1 relative h-5">
                <motion.div
                  className="absolute h-full rounded flex items-center justify-center"
                  style={{
                    backgroundColor: color,
                    left: `${leftPct}%`,
                  }}
                  initial={{ width: 0 }}
                  animate={{ width: `${widthPct}%` }}
                  transition={{ duration: 0.6, delay: 0.1 + ri * 0.1, ease: "easeOut" }}
                >
                  <span className="text-white text-[10px] font-bold whitespace-nowrap">
                    {fase.period}
                  </span>
                </motion.div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────

export function BrandAuditReport({
  dimensions,
  result,
  aiInsights,
  onBack,
  onDownloadPdf,
  downloadingPdf,
}: BrandAuditReportProps) {
  const OverallIcon = TIER_ICONS[result.classification];
  const aiReport = aiInsights?.report;
  const today = new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="brand-audit-report space-y-8 max-w-5xl mx-auto">
      {/* ─── COVER HERO ─── */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="rounded-xl overflow-hidden shadow-xl border border-[var(--ba-border)]"
      >
        <div className="flex flex-col md:flex-row">
          {/* Bordeaux left panel */}
          <div className="md:w-[38%] bg-[var(--ba-bordeaux)] p-8 md:p-10 flex flex-col justify-between min-h-[280px] md:min-h-[380px] relative">
            <div />
            <div>
              <h1 className="text-white font-bold text-3xl md:text-4xl leading-tight">
                Auditoria<br />de Marca
              </h1>
              <div className="w-10 h-[3px] bg-[var(--ba-bordeaux-light)] rounded mt-4" />
              <p className="text-white/50 text-sm mt-4">
                Diagnóstico de Saúde da Marca
              </p>
            </div>
            <div className="flex items-center justify-between">
              <p className="text-white/35 text-xs">BRL Vanguard · {today}</p>
              <img src={brlLogo} alt="BRL Educação" className="h-6 opacity-80" />
            </div>
          </div>

          {/* Right content panel */}
          <div className="md:w-[62%] bg-[#fafafa] p-8 md:p-12 flex flex-col justify-center">
            <img src={vanguardLogo} alt="Vanguard" className="w-36 md:w-40 mb-6" />
            <h2 className="text-[var(--ba-bordeaux)] font-bold text-2xl md:text-[38px] leading-tight mb-4">
              Auditoria<br />de Marca
            </h2>
            <div className="border-l-[3px] border-[var(--ba-border)] pl-4 mb-6">
              <p className="text-[var(--ba-text-med)] text-sm leading-relaxed">
                Avaliação completa da saúde<br />e consistência da sua marca
              </p>
            </div>

            {/* Score badge */}
            <div className="flex items-center gap-3">
              <div
                className="rounded-xl px-4 py-2"
                style={{ backgroundColor: CLASSIFICATION_COLORS[result.classification] }}
              >
                <span className="text-white font-bold text-2xl tabular-nums">
                  {result.score.toFixed(1)}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--ba-text-dark)]">Pontuação Geral</p>
                <p className="text-xs text-[var(--ba-text-light)]">
                  {CLASSIFICATION_LABELS[result.classification]}
                </p>
              </div>
            </div>

            {/* Executive summary */}
            {aiReport?.executive_summary && (
              <div className="mt-6 space-y-3">
                <p className="text-sm text-[var(--ba-text-med)] leading-relaxed">
                  {aiReport.executive_summary.overall_assessment || OVERALL_EXPLANATIONS[result.classification]}
                </p>
                {aiReport.executive_summary.key_findings && (
                  <div className="space-y-1.5">
                    {aiReport.executive_summary.key_findings.map((finding, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-[var(--ba-text-med)]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--ba-bordeaux)] mt-0.5 shrink-0" />
                        <span>{finding}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </motion.div>

      {/* ─── DIMENSION OVERVIEW ─── */}
      <SectionSlide
        title="Visão por Dimensão"
        subtitle="Pontuação de cada dimensão em escala de 1 a 10"
        delay={0.1}
      >
        <DimensionBarsWeb results={result.dimensionResults} />

        {/* Color legend row */}
        <div className="flex items-center justify-center gap-6 flex-wrap mt-5 pt-4 border-t border-[var(--ba-border)]">
          {TIER_ORDER.map((tier) => (
            <div key={tier} className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: CLASSIFICATION_COLORS[tier] }}
              />
              <span className="text-xs text-[var(--ba-text-light)] font-medium">
                {CLASSIFICATION_LABELS[tier]}{" "}
                <span className="opacity-60">
                  ({tier === "OK" ? "7–10" : tier === "BRAND_UPDATE" ? "4–6" : "1–3"})
                </span>
              </span>
            </div>
          ))}
        </div>
      </SectionSlide>

      {/* ─── LOGO ANALYSIS ─── */}
      {aiReport?.logo_analysis && (
        <SectionSlide
          title="Análise Visual do Logo"
          subtitle="Avaliação técnica baseada nos elementos visuais observáveis"
          icon={ImageIcon}
          delay={0.15}
        >
          {/* Overall assessment callout */}
          <Callout className="border-[var(--ba-text-light)] mb-5">
            <p className="text-sm text-[var(--ba-text-med)] leading-relaxed">
              {aiReport.logo_analysis.overall_assessment}
            </p>
          </Callout>

          {/* 9 criteria grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {aiReport.logo_analysis.criteria.map((c, i) => {
              const borderColor = c.rating === "strong" ? "#686868" : c.rating === "adequate" ? "#686868" : "#93000E";
              const ratingLabel = c.rating === "strong" ? "Forte" : c.rating === "adequate" ? "Adequado" : "Fraco";
              return (
                <div key={i} className="rounded-lg p-3 border border-[var(--ba-border)] border-l-[3px]" style={{ borderLeftColor: borderColor }}>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <p className="text-xs font-bold text-[var(--ba-text-dark)]">{c.criterion}</p>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0" style={{ color: borderColor, backgroundColor: `${borderColor}15` }}>
                      {ratingLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ba-text-med)] leading-relaxed">{c.finding}</p>
                  <p className="text-xs text-[var(--ba-text-light)] mt-1.5 italic">{c.recommendation}</p>
                </div>
              );
            })}
          </div>

          {/* Positioning coherence */}
          <div className="rounded-lg p-3 border border-[var(--ba-border)] bg-[#fafafa] mt-4">
            <p className="text-xs font-bold text-[var(--ba-text-dark)] mb-1">Coerência com Posicionamento</p>
            <p className="text-xs text-[var(--ba-text-med)] leading-relaxed">
              {aiReport.logo_analysis.positioning_coherence}
            </p>
          </div>
        </SectionSlide>
      )}

      {/* ─── PER-DIMENSION SECTIONS ─── */}
      {result.dimensionResults.map((dr, di) => {
        const dim = dimensions[di];
        const aiDim = aiReport?.dimensions?.find((d) => d.dimension_id === dr.dimensionId);
        return (
          <SectionSlide
            key={dr.dimensionId}
            title={dim.name}
            subtitle={`${dim.criteria.length} critérios avaliados`}
            delay={0.15 + di * 0.05}
          >
            {/* Score + badge + specialist */}
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <span className="text-2xl font-bold tabular-nums" style={{ color: CLASSIFICATION_COLORS[dr.classification] }}>
                  {dr.score.toFixed(1)}
                </span>
                <span className="text-sm text-[var(--ba-text-light)]">/10</span>
                <ClassificationBadge classification={dr.classification} size="md" />
              </div>
              {aiDim?.specialist_title && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--ba-bordeaux)] bg-[var(--ba-bordeaux)]/10 px-2 py-0.5 rounded-full">
                  <UserCheck className="w-2.5 h-2.5" />
                  {aiDim.specialist_title}
                </span>
              )}
            </div>

            {/* Criteria bars */}
            <CriteriaBarsWeb criteria={dim.criteria} criteriaResults={dr.criteriaResults} />

            {/* Specialist analysis callout */}
            <Callout className="mt-4" style={{ borderLeftColor: CLASSIFICATION_COLORS[dr.classification] }}>
              <p className="text-sm text-[var(--ba-text-med)] leading-relaxed">
                {aiDim?.analysis || dim.explanations[dr.classification]}
              </p>
            </Callout>

            {/* Strengths / Weaknesses */}
            {aiDim && (
              <div className="grid sm:grid-cols-2 gap-3 mt-4">
                {aiDim.strengths.length > 0 && (
                  <div className="rounded-lg border border-[var(--ba-border)] border-l-[3px] border-l-[#686868] p-3 space-y-2">
                    <p className="text-xs font-bold text-[#686868]">Pontos Fortes</p>
                    {aiDim.strengths.map((str, i) => (
                      <p key={i} className="text-xs text-[var(--ba-text-med)] flex items-start gap-1.5">
                        <span className="text-[#686868] mt-0.5 font-bold">+</span> {str}
                      </p>
                    ))}
                  </div>
                )}
                {aiDim.weaknesses.length > 0 && (
                  <div className="rounded-lg border border-[var(--ba-border)] border-l-[3px] border-l-[var(--ba-bordeaux)] p-3 space-y-2">
                    <p className="text-xs font-bold text-[var(--ba-bordeaux)]">Pontos Fracos</p>
                    {aiDim.weaknesses.map((w, i) => (
                      <p key={i} className="text-xs text-[var(--ba-text-med)] flex items-start gap-1.5">
                        <span className="text-[var(--ba-bordeaux)] mt-0.5 font-bold">−</span> {w}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Action Points */}
            {aiDim?.recommendations && aiDim.recommendations.length > 0 && (
              <div className="mt-4 space-y-1">
                <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-2">
                  Pontos de Ação para Evolução
                </p>
                {aiDim.recommendations.map((rec, i) => {
                  const prioColor = rec.priority === "high" ? "#93000E" : "#686868";
                  const prioLabel = rec.priority === "high" ? "ALTA" : rec.priority === "medium" ? "MÉDIA" : "BAIXA";
                  return (
                    <div
                      key={i}
                      className="flex items-center gap-3 py-2 px-3 border-l-2"
                      style={{
                        borderLeftColor: prioColor,
                        backgroundColor: i % 2 === 0 ? "#ffffff" : "#fafafa",
                      }}
                    >
                      <div
                        className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                        style={{ backgroundColor: `${prioColor}20`, color: prioColor }}
                      >
                        {i + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-[var(--ba-text-dark)]">{rec.title}</p>
                          <span className="text-[10px] font-bold shrink-0" style={{ color: prioColor }}>
                            {prioLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ba-text-med)] leading-relaxed">{rec.description}</p>
                        {rec.impact && (
                          <p className="text-[10px] text-[var(--ba-text-light)] mt-0.5 flex items-center gap-1">
                            <TrendingUp className="w-2.5 h-2.5" />
                            {rec.impact}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionSlide>
        );
      })}

      {/* ─── CROSS-DIMENSION INSIGHTS ─── */}
      {aiReport?.cross_dimension_insights && aiReport.cross_dimension_insights.length > 0 && (
        <SectionSlide
          title="Insights Cruzados entre Dimensões"
          subtitle="Padrões identificados que conectam múltiplas dimensões"
          icon={Lightbulb}
          delay={0.5}
        >
          <div className="space-y-3">
            {aiReport.cross_dimension_insights.map((insight, i) => {
              const borderColor = insight.risk_level === "high" ? "#93000E" : "#686868";
              return (
                <div
                  key={i}
                  className="rounded-lg p-4 border border-[var(--ba-border)] border-l-[3px]"
                  style={{ borderLeftColor: borderColor }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-sm font-bold text-[var(--ba-text-dark)]">{insight.title}</p>
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
                      style={{ color: borderColor, backgroundColor: `${borderColor}15` }}
                    >
                      {insight.risk_level === "high" ? "Alto risco" : insight.risk_level === "medium" ? "Médio risco" : "Baixo risco"}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ba-text-med)] leading-relaxed">{insight.description}</p>
                  <div className="flex gap-1.5 mt-2">
                    {insight.dimensions_involved.map((d) => (
                      <span key={d} className="text-[10px] bg-[#f0f0f0] text-[var(--ba-text-light)] px-1.5 py-0.5 rounded">
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </SectionSlide>
      )}

      {/* ─── ACTION PLAN ─── */}
      {aiReport?.action_plan && (
        <SectionSlide
          title="Plano de Ação"
          icon={Calendar}
          delay={0.55}
        >
          <div className="space-y-5">
            {[
              { key: "immediate" as const, label: "Imediato (0–30 dias)", items: aiReport.action_plan.immediate },
              { key: "short_term" as const, label: "Curto Prazo (1–3 meses)", items: aiReport.action_plan.short_term },
              { key: "medium_term" as const, label: "Médio Prazo (3–6 meses)", items: aiReport.action_plan.medium_term },
            ].map(({ key, label, items }) =>
              items.length > 0 ? (
                <div key={key} className="space-y-2">
                  <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider">{label}</p>
                  {items.map((item, i) => {
                    const effortColor = item.effort === "high" ? "#93000E" : "#686868";
                    return (
                      <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-[#fafafa] border border-[var(--ba-border)]">
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded mt-0.5 shrink-0"
                          style={{ color: effortColor, backgroundColor: `${effortColor}15` }}
                        >
                          {item.effort === "low" ? "Fácil" : item.effort === "medium" ? "Médio" : "Alto"}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-[var(--ba-text-dark)]">{item.action}</p>
                          <p className="text-xs text-[var(--ba-text-med)] mt-0.5">{item.expected_impact}</p>
                          <div className="flex gap-2 mt-1 text-[10px] text-[var(--ba-text-light)]">
                            <span>{item.dimension}</span>
                            <span>&middot;</span>
                            <span>{item.criterion}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null,
            )}
          </div>
        </SectionSlide>
      )}

      {/* ─── QUICK WINS ─── */}
      {aiReport?.quick_wins && aiReport.quick_wins.length > 0 && (
        <SectionSlide
          title="Ações Rápidas"
          subtitle="Ações de alto impacto e baixo esforço para resultados rápidos"
          icon={Zap}
          delay={0.6}
        >
          <div className="space-y-2">
            {aiReport.quick_wins.map((qw, i) => (
              <div
                key={i}
                className="rounded-lg p-3 border border-[var(--ba-border)] border-l-[3px] border-l-[var(--ba-text-light)]"
              >
                <div className="flex items-start gap-3">
                  <Zap className="w-4 h-4 text-[var(--ba-bordeaux)] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-[var(--ba-text-dark)]">{qw.title}</p>
                    <p className="text-xs text-[var(--ba-text-med)] mt-0.5">{qw.description}</p>
                    <p className="text-[10px] text-[var(--ba-text-light)] mt-1">Ref: {qw.indicator_ref}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionSlide>
      )}

      {/* ─── URGENCY RANKING ─── */}
      {aiReport?.urgency_ranking && aiReport.urgency_ranking.items.length > 0 && (
        <SectionSlide
          title={aiReport.urgency_ranking.title}
          subtitle={aiReport.urgency_ranking.description}
          icon={BarChart3}
          delay={0.65}
        >
          {/* Ranking bars (gap values inside bars — PDF style) */}
          <RankingBarsWeb
            items={aiReport.urgency_ranking.items.map((item) => ({
              area: item.criterion,
              indice: Math.round((10 - item.score) * 10) / 10,
            }))}
          />

          {/* Detailed items */}
          <div className="space-y-3 mt-5">
            {aiReport.urgency_ranking.items.map((item, i) => {
              const colors = URGENCY_COLORS[item.urgency_level];
              return (
                <div key={i} className="rounded-lg p-4 border border-[var(--ba-border)]">
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-bold text-[var(--ba-text-light)]/40 tabular-nums w-6">
                        #{item.rank}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-[var(--ba-text-dark)]">{item.criterion}</p>
                        <p className="text-[10px] text-[var(--ba-text-light)]">{item.dimension}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn("text-lg font-bold tabular-nums", colors.text)}>
                        {item.score.toFixed(1)}
                      </span>
                      <span className="text-xs text-[var(--ba-text-light)]">/10</span>
                      <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded", colors.badge)}>
                        {colors.label}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--ba-text-med)] leading-relaxed mb-3">{item.justification}</p>
                  <div className="rounded-md p-3 bg-white border border-[var(--ba-border)]">
                    <p className="text-xs font-bold text-[var(--ba-text-dark)] mb-1">{item.solution.title}</p>
                    <p className="text-xs text-[var(--ba-text-med)] leading-relaxed">{item.solution.description}</p>
                    {item.solution.tool_suggestion && (
                      <p className="text-[10px] text-[var(--ba-text-light)] mt-1">
                        Ferramenta sugerida: <span className="font-semibold text-[var(--ba-text-dark)]">{item.solution.tool_suggestion}</span>
                      </p>
                    )}
                    <SourceLink url={item.solution.reference_url} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Strategic insight callout */}
          <Callout className="mt-4">
            <div className="flex items-start gap-2">
              <Lightbulb className="w-4 h-4 text-[var(--ba-bordeaux)] mt-0.5 shrink-0" />
              <p className="text-xs text-[var(--ba-text-med)] leading-relaxed">
                {aiReport.urgency_ranking.strategic_insight}
              </p>
            </div>
          </Callout>

          <KeyTermsBar terms={aiReport.urgency_ranking.key_terms} />
        </SectionSlide>
      )}

      {/* ─── IMPLEMENTATION TIMELINE ─── */}
      {aiReport?.implementation_timeline && aiReport.implementation_timeline.phases.length > 0 && (
        <SectionSlide
          title={aiReport.implementation_timeline.title}
          subtitle={`${aiReport.implementation_timeline.description} · Duração total: ${aiReport.implementation_timeline.total_duration}`}
          icon={Clock}
          delay={0.7}
        >
          {/* Gantt chart */}
          <GanttTimelineWeb
            phases={aiReport.implementation_timeline.phases.map((p) => ({
              phase: p.phase,
              name: p.name,
              period: p.period,
              focus: p.focus,
            }))}
            totalDuration={aiReport.implementation_timeline.total_duration}
          />

          {/* Phase table with bordeaux header */}
          <div className="mt-5 rounded-lg overflow-hidden border border-[var(--ba-border)]">
            <div className="flex bg-[var(--ba-bordeaux)] text-white text-[10px] font-bold uppercase tracking-wider">
              <div className="flex-[1.5] px-3 py-2">Fase</div>
              <div className="flex-1 px-3 py-2">Período</div>
              <div className="flex-[3.5] px-3 py-2">Foco Principal</div>
            </div>
            {aiReport.implementation_timeline.phases.map((phase) => (
              <div
                key={phase.phase}
                className="flex items-center border-b border-[var(--ba-border)] last:border-b-0"
              >
                <div className="flex-[1.5] px-3 py-2 text-xs font-bold text-[var(--ba-text-dark)]">
                  {phase.phase}. {phase.name}
                </div>
                <div className="flex-1 px-3 py-2 text-[11px] text-[var(--ba-text-dark)]">{phase.period}</div>
                <div className="flex-[3.5] px-3 py-2 text-[11px] text-[var(--ba-text-med)]">{phase.focus}</div>
              </div>
            ))}
          </div>

          {/* Deliverables per phase */}
          <div className="mt-4 space-y-3">
            {aiReport.implementation_timeline.phases.map((phase, pi) => {
              const color = PHASE_COLORS[pi % PHASE_COLORS.length];
              return (
                <div key={pi} className="rounded-lg border border-[var(--ba-border)] p-4 relative overflow-hidden">
                  <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-lg" style={{ backgroundColor: color }} />
                  <div className="pl-3">
                    <div className="flex items-center gap-2 mb-2">
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: color }}
                      >
                        {phase.phase}
                      </span>
                      <p className="text-sm font-bold text-[var(--ba-text-dark)]">{phase.name}</p>
                      <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-[#f0f0f0] text-[var(--ba-text-light)] shrink-0 ml-auto">
                        {phase.period}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {phase.deliverables.map((d, di) => (
                        <div key={di} className="flex items-start gap-2 p-2 rounded-md bg-[#fafafa]">
                          <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color }} />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-[var(--ba-text-dark)]">{d.title}</p>
                            <p className="text-xs text-[var(--ba-text-med)] leading-relaxed mt-0.5">{d.description}</p>
                            <SourceLink url={d.reference_url} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <KeyTermsBar terms={aiReport.implementation_timeline.key_terms} />
        </SectionSlide>
      )}

      {/* ─── STRATEGIC CONCLUSION ─── */}
      {aiReport?.strategic_conclusion && (
        <SectionSlide
          title={aiReport.strategic_conclusion.title}
          icon={Flag}
          delay={0.75}
        >
          {/* Main description */}
          <Callout className="mb-5">
            <p className="text-sm text-[var(--ba-text-med)] leading-relaxed">
              {aiReport.strategic_conclusion.description}
            </p>
          </Callout>

          {/* 3 Numbered directives — PDF style: large gray number + bordeaux title */}
          <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-3">
            Diretrizes Estratégicas
          </p>
          <div className="space-y-4">
            {aiReport.strategic_conclusion.directives.map((dir, i) => (
              <div key={i} className="flex items-start gap-4">
                <span className="text-3xl font-bold text-[var(--ba-text-light)]/40 tabular-nums w-8 text-center shrink-0 leading-none pt-1">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[var(--ba-bordeaux)] mb-1">{dir.title}</p>
                  <p className="text-xs text-[var(--ba-text-med)] leading-relaxed">{dir.description}</p>
                  <div className="mt-2 flex items-start gap-1.5 p-2 rounded-md bg-[var(--ba-bordeaux-tint)] border-l-2 border-[var(--ba-text-light)]">
                    <TrendingUp className="w-3 h-3 text-[var(--ba-text-light)] mt-0.5 shrink-0" />
                    <p className="text-[10px] text-[var(--ba-text-light)] font-medium">{dir.expected_outcome}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Expected result */}
          <div className="mt-5 rounded-lg p-4 bg-[var(--ba-bordeaux-tint)] border-l-[3px] border-[var(--ba-text-light)]">
            <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-1">
              Resultado Esperado
            </p>
            <p className="text-sm font-bold text-[var(--ba-text-dark)] leading-relaxed">
              {aiReport.strategic_conclusion.expected_result}
            </p>
          </div>

          {/* Final recommendation */}
          <div className="mt-5 rounded-lg p-5 bg-[var(--ba-bordeaux)]/10 border border-[var(--ba-bordeaux)]/20 text-center">
            <p className="text-sm font-bold text-[var(--ba-bordeaux)] leading-relaxed">
              {aiReport.strategic_conclusion.final_recommendation}
            </p>
          </div>

          <KeyTermsBar terms={aiReport.strategic_conclusion.key_terms} />
        </SectionSlide>
      )}

      {/* ─── LEGEND + ACTIONS ─── */}
      <div className="rounded-xl border border-[var(--ba-border)] bg-white p-4">
        <div className="flex items-center justify-center gap-8 flex-wrap">
          {TIER_ORDER.map((tier) => (
            <div key={tier} className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: CLASSIFICATION_COLORS[tier] }}
              />
              <span className="text-xs text-[var(--ba-text-light)] font-medium">
                {CLASSIFICATION_LABELS[tier]}{" "}
                <span className="opacity-60">
                  ({tier === "OK" ? "7–10" : tier === "BRAND_UPDATE" ? "4–6" : "1–3"})
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-center pb-8">
        <Button variant="outline" onClick={onBack} className="gap-2 h-11 font-sora">
          <ArrowLeft className="w-4 h-4" />
          Voltar para Avaliação
        </Button>
        <Button
          onClick={onDownloadPdf}
          disabled={downloadingPdf}
          className="gap-2 h-11 shadow-lg shadow-primary/20 font-sora"
        >
          {downloadingPdf ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          Baixar PDF
        </Button>
      </div>
    </div>
  );
}
