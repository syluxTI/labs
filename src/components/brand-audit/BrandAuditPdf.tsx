import { Buffer } from "buffer";
if (!globalThis.Buffer) globalThis.Buffer = Buffer;

import {
  Document,
  Font,
  Page,
  Text,
  View,
  StyleSheet,
  pdf,
  Svg,
  Rect,
  Circle,
  G,
  Line,
  Image,
} from "@react-pdf/renderer";
import type { BrandDimension, OverallResult, BrandClassification, BrandAuditAiInsights } from "@/types/brand-audit";
import { CLASSIFICATION_COLORS, CLASSIFICATION_LABELS, OVERALL_EXPLANATIONS } from "@/lib/brand-audit-scoring";
import { captureError } from "@/lib/sentry";

const _logoUrl = new URL("../../assets/vanguard-product-logo.png", import.meta.url);
const vanguardLogo = _logoUrl.protocol === "file:" ? _logoUrl.pathname : _logoUrl.href;
const _brlLogoUrl = new URL("../../assets/brl-educacao.png", import.meta.url);
const brlLogo = _brlLogoUrl.protocol === "file:" ? _brlLogoUrl.pathname : _brlLogoUrl.href;

Font.register({
  family: "Sora",
  fonts: [
    { src: "/fonts/Sora-Regular.ttf", fontWeight: 400 },
    { src: "/fonts/Sora-SemiBold.ttf", fontWeight: 600 },
    { src: "/fonts/Sora-Bold.ttf", fontWeight: 700 },
  ],
});
Font.registerHyphenationCallback((word: string) => [word]);

const PAGE_16_9: [number, number] = [960, 540];
const BORDEAUX = "#93000E";
const BORDEAUX_LIGHT = "#b8001a";
const WHITE = "#ffffff";
const LIGHT_BG = "#fafafa";
const CARD_BG = "#ffffff";
const BORDER = "#e8e8e8";
const TEXT_DARK = "#1a1a1a";
const TEXT_MED = "#555555";
const TEXT_LIGHT = "#686868";
const BORDEAUX_TINT = "#faf0f0";
const GREY = "#686868";

const RANKING_COLORS = ["#93000E", "#686868", "#93000E", "#686868", "#93000E"];
const GANTT_COLORS = ["#93000E", "#686868", "#93000E", "#686868", "#93000E"];

const s = StyleSheet.create({
  page: { flexDirection: "row", fontSize: 10, fontFamily: "Sora", color: TEXT_DARK, backgroundColor: LIGHT_BG },
  sidebar: { width: 180, backgroundColor: BORDEAUX, padding: 20, paddingTop: 44, justifyContent: "flex-start" },
  sidebarTitle: { fontFamily: "Sora", fontWeight: 700, color: WHITE, fontSize: 17, lineHeight: 1.35 },
  sidebarSub: { fontFamily: "Sora", fontWeight: 400, color: "rgba(255,255,255,0.6)", fontSize: 8, marginTop: 10, lineHeight: 1.4 },
  sidebarAccent: { width: 32, height: 3, backgroundColor: BORDEAUX_LIGHT, marginTop: 14, borderRadius: 2 },
  content: { flex: 1, padding: 36, paddingTop: 28 },
  pageTitle: { fontFamily: "Sora", fontWeight: 700, fontSize: 20, color: BORDEAUX, marginBottom: 6, lineHeight: 1.2 },
  pageSub: { fontSize: 9, color: TEXT_LIGHT, marginBottom: 16 },
  bodyText: { fontSize: 10, lineHeight: 1.5, color: TEXT_MED, textAlign: "justify", marginBottom: 10 },
  card: { backgroundColor: CARD_BG, borderRadius: 6, padding: 16, marginBottom: 12, border: `1 solid ${BORDER}` },
  sectionLabel: { fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: GREY, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 },
  tableHeader: { flexDirection: "row", borderBottom: `1 solid ${BORDEAUX}`, paddingBottom: 6, marginBottom: 2 },
  tableHeaderText: { fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, textTransform: "uppercase", letterSpacing: 0.5, paddingRight: 6 },
  tableRow: { flexDirection: "row", paddingVertical: 7, borderBottom: `0.5 solid ${BORDER}`, alignItems: "center" },
  tableCell: { fontSize: 9, color: TEXT_DARK, paddingRight: 6 },
  callout: { borderLeft: `3 solid ${BORDEAUX}`, backgroundColor: BORDEAUX_TINT, padding: 12, borderRadius: 2, marginTop: 10 },
});

function SlideSidebar({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={s.sidebar}>
      <Text style={s.sidebarTitle}>{title}</Text>
      <View style={s.sidebarAccent} />
      {subtitle && <Text style={s.sidebarSub}>{subtitle}</Text>}
      <Image src={brlLogo} style={{ position: "absolute", bottom: 18, left: 18, width: 100 }} />
    </View>
  );
}

function PageLogo() {
  return (
    <View style={{ position: "absolute", bottom: 10, right: 10 }}>
      <Image src={vanguardLogo} style={{ width: 50 }} />
    </View>
  );
}

function classColor(c: BrandClassification) {
  return CLASSIFICATION_COLORS[c];
}

function fmtBR(value: number, decimals = 1): string {
  return value.toFixed(decimals).replace(".", ",");
}

// ── SVG Bar Chart: Dimension scores ──────────────────────────────
function DimensionBarsChart({ results }: { results: OverallResult["dimensionResults"] }) {
  const w = 680, h = 210, ml = 160, barH = 24, gap = 10;
  const chartW = w - ml - 40;
  const maxVal = 10;

  return (
    <Svg width={w} height={h}>
      {results.map((dr, i) => {
        const y = i * (barH + gap) + 6;
        const barW = (dr.score / maxVal) * chartW;
        const color = classColor(dr.classification);
        return (
          <G key={dr.dimensionId}>
            <Text x={0} y={y + barH / 2 + 4} fill={TEXT_MED} style={{ fontSize: 9, fontWeight: 600 }}>
              {dr.dimensionName}
            </Text>
            <Rect x={ml} y={y} width={chartW} height={barH} fill="#efefef" rx={4} />
            <Rect x={ml} y={y} width={Math.max(6, barW)} height={barH} fill={color} rx={4} />
            <Text x={ml + Math.max(6, barW) + 8} y={y + barH / 2 + 4} fill={TEXT_DARK} style={{ fontSize: 10, fontWeight: 700 }}>
              {dr.score.toFixed(1)}
            </Text>
          </G>
        );
      })}
    </Svg>
  );
}

// ── SVG Bar Chart: Criteria scores within a dimension (compact) ──
function CriteriaBarsChart({ criteria, results }: { criteria: BrandDimension["criteria"]; results: OverallResult["dimensionResults"][0]["criteriaResults"] }) {
  const w = 680, barH = 16, gap = 5, ml = 170;
  const h = results.length * (barH + gap) + 8;
  const chartW = w - ml - 50;
  const maxVal = 10;

  return (
    <Svg width={w} height={h}>
      {results.map((cr, i) => {
        const y = i * (barH + gap) + 4;
        const barW = (cr.score / maxVal) * chartW;
        const color = classColor(cr.classification);
        return (
          <G key={cr.criterionId}>
            <Text x={0} y={y + barH / 2 + 3} fill={TEXT_MED} style={{ fontSize: 8 }}>
              {criteria[i].name}
            </Text>
            <Rect x={ml} y={y} width={chartW} height={barH} fill="#efefef" rx={3} />
            <Rect x={ml} y={y} width={Math.max(5, barW)} height={barH} fill={color} rx={3} />
            <Text x={ml + Math.max(5, barW) + 6} y={y + barH / 2 + 3} fill={TEXT_DARK} style={{ fontSize: 9, fontWeight: 700 }}>
              {cr.score}
            </Text>
          </G>
        );
      })}
    </Svg>
  );
}

// ── Legend row ──
function Legend() {
  const items: { tier: BrandClassification; range: string }[] = [
    { tier: "OK", range: "7–10" },
    { tier: "BRAND_UPDATE", range: "4–6" },
    { tier: "REBRANDING", range: "1–3" },
  ];
  return (
    <View style={{ flexDirection: "row", gap: 20, marginTop: 10 }}>
      {items.map(({ tier, range }) => (
        <View key={tier} style={{ flexDirection: "row", alignItems: "center" }}>
          <Svg width={10} height={10}>
            <Circle cx={5} cy={5} r={4} fill={CLASSIFICATION_COLORS[tier]} />
          </Svg>
          <Text style={{ fontSize: 7.5, color: TEXT_LIGHT, marginLeft: 4 }}>
            {CLASSIFICATION_LABELS[tier]} ({range})
          </Text>
        </View>
      ))}
    </View>
  );
}

// ── Ranking Bar Chart (values INSIDE bars) — devolutiva format ───
function RankingBars({ items }: { items: Array<{ area: string; indice: number }> }) {
  const w = 500;
  const barH = 32;
  const gap = 12;
  const ml = 160;
  const mr = 10;
  const chartW = w - ml - mr;
  const maxVal = Math.max(...items.map((p) => p.indice), 1);
  const h = items.length * (barH + gap) + 4;

  return (
    <View style={{ marginBottom: 8 }}>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        {items.map((item, i) => {
          const y = i * (barH + gap);
          const bw = (item.indice / maxVal) * chartW;
          const color = RANKING_COLORS[i] || RANKING_COLORS[4];
          return (
            <G key={`rb${i}`}>
              <Text x={ml - 8} y={y + barH / 2 + 3} textAnchor="end" fill={TEXT_DARK} style={{ fontSize: 9 }}>
                {item.area}
              </Text>
              <Rect x={ml} y={y} width={chartW} height={barH} fill="#e8e8e8" rx={2} />
              <Rect x={ml} y={y} width={bw} height={barH} fill={color} rx={2} />
              <Text x={ml + bw - 6} y={y + barH / 2 + 3} textAnchor="end" fill={WHITE} style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700 }}>
                {fmtBR(item.indice)}
              </Text>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

// ── Gantt Chart (Cronograma) — devolutiva format ─────────────────
function GanttChart({ fases, totalDuration }: { fases: Array<{ fase: number; nome: string; periodo: string; foco: string }>; totalDuration?: string }) {
  const parseMonths = (periodo: string): [number, number] => {
    const nums = periodo.match(/\d+/g);
    if (nums && nums.length >= 2) return [parseInt(nums[0]), parseInt(nums[nums.length - 1])];
    if (nums && nums.length === 1) return [parseInt(nums[0]), parseInt(nums[0])];
    return [1, 1];
  };
  const w = 500;
  const barH = 20;
  const rowGap = 8;
  const ml = 140;
  const mr = 10;
  const chartW = w - ml - mr;
  const maxEnd = Math.max(...fases.map(f => parseMonths(f.periodo)[1]));
  const totalM = maxEnd + 1;
  const rows = [...fases].reverse();
  const h = rows.length * (barH + rowGap) + 34;

  return (
    <View style={{ alignItems: "center", marginBottom: 6 }}>
      <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK, textAlign: "center" as const, marginBottom: 4 }}>
        {"Cronograma de Implementação"}{totalDuration ? ` — ${totalDuration}` : ""}
      </Text>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        {Array.from({ length: totalM + 1 }, (_, m) => {
          const x = ml + (m / totalM) * chartW;
          return (
            <G key={`m${m}`}>
              <Line x1={x} y1={0} x2={x} y2={h - 18} stroke="#e8e8e8" strokeWidth={0.5} strokeDasharray="2,2" />
              <Text x={x} y={h - 6} textAnchor="middle" fill={TEXT_LIGHT} style={{ fontSize: 6 }}>M{m}</Text>
            </G>
          );
        })}
        {rows.map((fase, i) => {
          const [startM, endM] = parseMonths(fase.periodo);
          const y = 6 + i * (barH + rowGap);
          const x = ml + (startM / totalM) * chartW;
          const bw = Math.max(((endM - startM + 1) / totalM) * chartW, 20);
          const color = GANTT_COLORS[(fases.length - 1 - i) % GANTT_COLORS.length];
          return (
            <G key={`f${fase.fase}`}>
              <Text x={ml - 6} y={y + barH / 2 + 3} textAnchor="end" fill={TEXT_DARK} style={{ fontSize: 7 }}>
                {fase.nome}
              </Text>
              <Rect x={x} y={y} width={bw} height={barH} fill={color} rx={2} />
              <Text x={x + bw / 2} y={y + barH / 2 + 3} textAnchor="middle" fill={WHITE} style={{ fontSize: 6, fontFamily: "Sora", fontWeight: 700 }}>
                {fase.periodo}
              </Text>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

// ── Document ─────────────────────────────────────────────────────
interface BrandAuditPdfDocProps {
  dimensions: BrandDimension[];
  result: OverallResult;
  aiInsights?: BrandAuditAiInsights;
}

function BrandAuditPdfDoc({ dimensions, result, aiInsights }: BrandAuditPdfDocProps) {
  const aiReport = aiInsights?.report;
  const today = new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });

  return (
    <Document>
      {/* PAGE 1: COVER */}
      <Page size={PAGE_16_9} style={{ flexDirection: "row", fontFamily: "Sora" }}>
        <View style={{ width: "38%", backgroundColor: BORDEAUX, padding: 36, justifyContent: "space-between" }}>
          <View />
          <View>
            <Text style={{ fontFamily: "Sora", fontWeight: 700, color: WHITE, fontSize: 28, lineHeight: 1.3 }}>
              Auditoria{"\n"}de Marca
            </Text>
            <View style={{ width: 40, height: 3, backgroundColor: BORDEAUX_LIGHT, marginTop: 16, borderRadius: 2 }} />
            <Text style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", marginTop: 16 }}>
              {"Diagnóstico de Saúde da Marca"}
            </Text>
          </View>
          <Text style={{ fontSize: 8, color: "rgba(255,255,255,0.35)" }}>{"BRL Vanguard · "}{today}</Text>
        </View>
        <View style={{ width: "62%", backgroundColor: LIGHT_BG, padding: 60, justifyContent: "center" }}>
          <Image src={vanguardLogo} style={{ width: 160, marginBottom: 30 }} />
          <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 38, color: BORDEAUX, lineHeight: 1.1, marginBottom: 16 }}>
            Auditoria{"\n"}de Marca
          </Text>
          <View style={{ borderLeft: `3 solid ${BORDER}`, paddingLeft: 16, marginBottom: 30 }}>
            <Text style={{ fontFamily: "Sora", fontWeight: 400, fontSize: 13, color: TEXT_MED, lineHeight: 1.5 }}>
              {"Avaliação completa da saúde"}{"\n"}{"e consistência da sua marca"}
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ backgroundColor: classColor(result.classification), borderRadius: 10, paddingHorizontal: 14, paddingVertical: 6 }}>
              <Text style={{ fontSize: 22, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>
                {result.score.toFixed(1)}
              </Text>
            </View>
            <View>
              <Text style={{ fontSize: 11, fontFamily: "Sora", fontWeight: 600, color: TEXT_DARK }}>
                Pontuação Geral
              </Text>
              <Text style={{ fontSize: 9, color: TEXT_LIGHT }}>
                {CLASSIFICATION_LABELS[result.classification]}
              </Text>
            </View>
          </View>
        </View>
      </Page>

      {/* PAGE 2: OVERVIEW */}
      <Page size={PAGE_16_9} style={s.page}>
        <SlideSidebar title={"Pontuação\nGeral"} subtitle={"Visão consolidada\ndas 6 dimensões"} />
        <View style={s.content}>
          <Text style={s.pageTitle}>Resultado Geral da Auditoria</Text>
          <Text style={s.pageSub}>{"Pontuação ponderada de todas as dimensões avaliadas"}</Text>

          <View style={{ flexDirection: "row", marginBottom: 16 }}>
            <View style={[s.card, { alignItems: "center", width: 120, marginRight: 20, paddingVertical: 20 }]}>
              <Text style={{ fontSize: 44, fontFamily: "Sora", fontWeight: 700, color: classColor(result.classification) }}>
                {result.score.toFixed(1)}
              </Text>
              <Text style={{ fontSize: 9, color: TEXT_LIGHT, marginTop: 2 }}>/10</Text>
              <View style={{ marginTop: 8, backgroundColor: classColor(result.classification), borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text style={{ fontSize: 8, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>
                  {CLASSIFICATION_LABELS[result.classification]}
                </Text>
              </View>
            </View>
            <View style={[s.card, { flex: 1, justifyContent: "center" }]}>
              <Text style={{ fontSize: 10, color: TEXT_MED, lineHeight: 1.6 }}>
                {aiReport?.executive_summary?.overall_assessment || OVERALL_EXPLANATIONS[result.classification]}
              </Text>
            </View>
          </View>

          <DimensionBarsChart results={result.dimensionResults} />
          <Legend />
          <PageLogo />
        </View>
      </Page>

      {/* PAGE: LOGO ANALYSIS (conditional) */}
      {aiReport?.logo_analysis && (
        <Page size={PAGE_16_9} style={s.page}>
          <SlideSidebar title={"Análise\ndo Logo"} subtitle={"Avaliação visual\ntécnica"} />
          <View style={s.content}>
            <Text style={s.pageTitle}>{"Análise Visual do Logo"}</Text>
            <Text style={s.pageSub}>{"Avaliação técnica baseada nos elementos visuais observáveis"}</Text>

            <View style={[s.card, { borderLeft: `3 solid ${GREY}`, marginBottom: 10 }]}>
              <Text style={{ fontSize: 9, color: TEXT_MED, lineHeight: 1.6 }}>
                {aiReport.logo_analysis.overall_assessment}
              </Text>
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {aiReport.logo_analysis.criteria.slice(0, 6).map((c, i) => {
                const borderColor = c.rating === "strong" ? "#686868" : c.rating === "adequate" ? "#686868" : "#93000E";
                return (
                  <View key={i} style={[s.card, { width: "31%", borderLeft: `3 solid ${borderColor}`, paddingVertical: 6, paddingHorizontal: 8, marginBottom: 5, marginRight: i % 3 < 2 ? "3.5%" : 0 }]}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
                      <Text style={{ fontSize: 7.5, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK }}>{c.criterion}</Text>
                      <Text style={{ fontSize: 6, fontFamily: "Sora", fontWeight: 600, color: borderColor }}>
                        {c.rating === "strong" ? "FORTE" : c.rating === "adequate" ? "ADEQUADO" : "FRACO"}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 7, color: TEXT_MED, lineHeight: 1.35 }}>{c.finding}</Text>
                  </View>
                );
              })}
            </View>

            <View style={[s.card, { marginTop: 8 }]}>
              <Text style={{ fontSize: 8, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK, marginBottom: 3 }}>{"Coerência com Posicionamento"}</Text>
              <Text style={{ fontSize: 8, color: TEXT_MED, lineHeight: 1.5 }}>
                {aiReport.logo_analysis.positioning_coherence}
              </Text>
            </View>
            <PageLogo />
          </View>
        </Page>
      )}

      {/* PER-DIMENSION PAGES (single page: chart + analysis + action points) */}
      {result.dimensionResults.map((dr, di) => {
        const dim = dimensions[di];
        const aiDim = aiReport?.dimensions?.find((d) => d.dimension_id === dr.dimensionId);
        const recs = aiDim?.recommendations || [];
        return (
          <Page key={dr.dimensionId} size={PAGE_16_9} style={s.page}>
            <SlideSidebar
              title={dim.name}
              subtitle={`${dim.criteria.length} critérios\navaliados`}
            />
            <View style={s.content}>
              <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
                <Text style={s.pageTitle}>{dim.name}</Text>
                <View style={{ marginLeft: 14, flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontSize: 22, fontFamily: "Sora", fontWeight: 700, color: classColor(dr.classification) }}>
                    {dr.score.toFixed(1)}
                  </Text>
                  <View style={{ backgroundColor: classColor(dr.classification), borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ fontSize: 8, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>
                      {CLASSIFICATION_LABELS[dr.classification]}
                    </Text>
                  </View>
                </View>
              </View>
              {aiDim?.specialist_title && (
                <Text style={{ fontSize: 8, color: BORDEAUX, fontFamily: "Sora", fontWeight: 600, marginBottom: 6 }}>
                  Parecer: {aiDim.specialist_title}
                </Text>
              )}

              <CriteriaBarsChart criteria={dim.criteria} results={dr.criteriaResults} />

              <View style={[s.card, { marginTop: 6, borderLeft: `3 solid ${classColor(dr.classification)}`, padding: 10, marginBottom: 6 }]}>
                <Text style={{ fontSize: 8.5, color: TEXT_MED, lineHeight: 1.5 }}>
                  {aiDim?.analysis || dim.explanations[dr.classification]}
                </Text>
              </View>

              {/* Action Points — compact list integrated in feedback */}
              {recs.length > 0 && (
                <View>
                  <Text style={{ fontSize: 8, fontFamily: "Sora", fontWeight: 700, color: GREY, textTransform: "uppercase" as const, letterSpacing: 0.5, marginBottom: 4 }}>
                    {"Pontos de Ação"}
                  </Text>
                  {recs.slice(0, 5).map((rec, ri) => {
                    const prioColor = rec.priority === "high" ? "#93000E" : rec.priority === "medium" ? "#686868" : "#686868";
                    const prioLabel = rec.priority === "high" ? "ALTA" : rec.priority === "medium" ? "MÉDIA" : "BAIXA";
                    return (
                      <View key={ri} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 3, paddingHorizontal: 6, backgroundColor: ri % 2 === 0 ? CARD_BG : LIGHT_BG, borderLeft: `2 solid ${prioColor}`, marginBottom: 1 }}>
                        <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: `${prioColor}20`, alignItems: "center", justifyContent: "center", marginRight: 6 }}>
                          <Text style={{ fontSize: 7, fontWeight: 700, color: prioColor }}>{ri + 1}</Text>
                        </View>
                        <Text style={{ fontSize: 7.5, color: TEXT_DARK, flex: 1 }}>{rec.title}</Text>
                        <Text style={{ fontSize: 6, fontFamily: "Sora", fontWeight: 600, color: prioColor }}>{prioLabel}</Text>
                      </View>
                    );
                  })}
                </View>
              )}
              <PageLogo />
            </View>
          </Page>
        );
      })}

      {/* CROSS-DIMENSION INSIGHTS (AI only) */}
      {aiReport?.cross_dimension_insights && aiReport.cross_dimension_insights.length > 0 && (
        <Page size={PAGE_16_9} style={s.page}>
          <SlideSidebar title={"Insights\nCruzados"} subtitle={"Padrões entre\ndimensões"} />
          <View style={s.content}>
            <Text style={s.pageTitle}>{"Insights Cruzados entre Dimensões"}</Text>
            <Text style={s.pageSub}>{"Padrões identificados que conectam múltiplas dimensões"}</Text>
            {aiReport.cross_dimension_insights.slice(0, 4).map((insight, i) => (
              <View key={i} style={[s.card, { borderLeft: `3 solid ${insight.risk_level === "high" ? "#93000E" : "#686868"}` }]}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                  <Text style={{ fontSize: 10, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK }}>{insight.title}</Text>
                  <Text style={{ fontSize: 7, color: insight.risk_level === "high" ? "#93000E" : "#686868", fontFamily: "Sora", fontWeight: 600 }}>
                    {insight.risk_level === "high" ? "ALTO RISCO" : insight.risk_level === "medium" ? "MÉDIO RISCO" : "BAIXO RISCO"}
                  </Text>
                </View>
                <Text style={{ fontSize: 8.5, color: TEXT_MED, lineHeight: 1.5 }}>{insight.description}</Text>
                <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
                  {insight.dimensions_involved.map((d) => (
                    <Text key={d} style={{ fontSize: 7, color: TEXT_LIGHT, backgroundColor: "#f0f0f0", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3 }}>{d}</Text>
                  ))}
                </View>
              </View>
            ))}
            <PageLogo />
          </View>
        </Page>
      )}

      {/* QUICK WINS (AI only) */}
      {aiReport?.quick_wins && aiReport.quick_wins.length > 0 && (
        <Page size={PAGE_16_9} style={s.page}>
          <SlideSidebar title={"Ações\nRápidas"} subtitle={"Alto impacto\nbaixo esforço"} />
          <View style={s.content}>
            <Text style={s.pageTitle}>Ações Rápidas</Text>
            <Text style={s.pageSub}>{"Ações de alto impacto e baixo esforço para resultados rápidos"}</Text>
            {aiReport.quick_wins.slice(0, 5).map((qw, i) => (
              <View key={i} style={{ backgroundColor: CARD_BG, borderRadius: 5, padding: 10, marginBottom: 4, border: `1 solid ${BORDER}`, borderLeft: `3 solid ${GREY}` }}>
                <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK }}>{qw.title}</Text>
                <Text style={{ fontSize: 8, color: TEXT_MED, lineHeight: 1.4, marginTop: 2 }}>{qw.description}</Text>
                <Text style={{ fontSize: 6.5, color: TEXT_LIGHT, marginTop: 2 }}>Ref: {qw.indicator_ref}</Text>
              </View>
            ))}
            <PageLogo />
          </View>
        </Page>
      )}

      {/* RANKING DE URGÊNCIA (devolutiva format: bar chart + insight callout) */}
      {aiReport?.urgency_ranking && aiReport.urgency_ranking.items.length > 0 && (
        <Page size={PAGE_16_9} style={s.page}>
          <SlideSidebar title={"Ranking de\nUrgência"} subtitle={"Critérios por\nnecessidade de\nintervenção"} />
          <View style={s.content}>
            <Text style={s.pageTitle}>{aiReport.urgency_ranking.title}</Text>
            <Text style={s.bodyText}>{aiReport.urgency_ranking.description}</Text>

            <RankingBars items={aiReport.urgency_ranking.items.map(item => ({
              area: item.criterion,
              indice: Math.round((10 - item.score) * 10) / 10,
            }))} />

            <View style={s.callout}>
              <Text style={s.sectionLabel}>{"Insight Estratégico"}</Text>
              <Text style={{ fontSize: 10, color: TEXT_MED, lineHeight: 1.5, textAlign: "justify" as const }}>
                {aiReport.urgency_ranking.strategic_insight}
              </Text>
            </View>
            <PageLogo />
          </View>
        </Page>
      )}

      {/* CRONOGRAMA DE IMPLEMENTAÇÃO (devolutiva format: Gantt chart + phase table) */}
      {aiReport?.implementation_timeline && aiReport.implementation_timeline.phases.length > 0 && (
        <Page size={PAGE_16_9} style={s.page}>
          <SlideSidebar title={"Cronograma\nde\nImplementação"} subtitle={`Horizonte:\n${aiReport.implementation_timeline.total_duration}`} />
          <View style={s.content}>
            <Text style={s.pageTitle}>{aiReport.implementation_timeline.title}</Text>

            <GanttChart
              fases={aiReport.implementation_timeline.phases.map(p => ({
                fase: p.phase,
                nome: p.name,
                periodo: p.period,
                foco: p.focus,
              }))}
              totalDuration={aiReport.implementation_timeline.total_duration}
            />

            <View style={[s.tableHeader, { marginTop: 8 }]}>
              <Text style={[s.tableHeaderText, { flex: 1.5 }]}>Fase</Text>
              <Text style={[s.tableHeaderText, { flex: 1 }]}>{"Período"}</Text>
              <Text style={[s.tableHeaderText, { flex: 3.5 }]}>Foco Principal</Text>
            </View>
            {aiReport.implementation_timeline.phases.map((phase) => (
              <View key={phase.phase} style={[s.tableRow, { paddingVertical: 5 }]}>
                <Text style={[s.tableCell, { flex: 1.5, fontFamily: "Sora", fontWeight: 700 }]}>{phase.phase}. {phase.name}</Text>
                <Text style={[s.tableCell, { flex: 1, fontSize: 8 }]}>{phase.period}</Text>
                <Text style={[s.tableCell, { flex: 3.5, fontSize: 8, color: TEXT_MED }]}>{phase.focus}</Text>
              </View>
            ))}
            <PageLogo />
          </View>
        </Page>
      )}

      {/* CONCLUSÃO ESTRATÉGICA (devolutiva format: numbered directives + resultado) */}
      {aiReport?.strategic_conclusion && (
        <Page size={PAGE_16_9} style={s.page}>
          <SlideSidebar title={"Conclusão e\nDiretrizes"} />
          <View style={s.content}>
            <Text style={s.pageTitle}>{aiReport.strategic_conclusion.title}</Text>
            <Text style={s.bodyText}>{aiReport.strategic_conclusion.description}</Text>

            {/* Numbered directives */}
            {aiReport.strategic_conclusion.directives.map((dir, i) => (
              <View key={i} style={{ flexDirection: "row", marginBottom: 10 }}>
                <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 20, color: GREY, width: 28, textAlign: "center" as const }}>
                  {i + 1}
                </Text>
                <View style={{ flex: 1, paddingTop: 3 }}>
                  <Text style={{ fontSize: 10, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, marginBottom: 2 }}>
                    {dir.title}
                  </Text>
                  <Text style={{ fontSize: 8, color: TEXT_MED, lineHeight: 1.4, textAlign: "justify" as const }}>{dir.description}</Text>
                </View>
              </View>
            ))}

            {/* Resultado Esperado */}
            <View style={{ backgroundColor: BORDEAUX_TINT, borderLeft: `3 solid ${GREY}`, padding: 14, marginTop: 10 }}>
              <Text style={[s.sectionLabel, { color: GREY }]}>Resultado Esperado</Text>
              <Text style={{ fontSize: 10, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK, lineHeight: 1.4 }}>
                {aiReport.strategic_conclusion.expected_result}
              </Text>
            </View>
            <PageLogo />
          </View>
        </Page>
      )}
    </Document>
  );
}

export async function downloadBrandAuditPdf(
  dimensions: BrandDimension[],
  result: OverallResult,
  aiInsights?: BrandAuditAiInsights,
  opts?: { companyId?: string; sessionId?: string },
) {
  const blob = await pdf(
    <BrandAuditPdfDoc dimensions={dimensions} result={result} aiInsights={aiInsights} />,
  ).toBlob();

  // Upload to storage associated with the client's company
  if (opts?.companyId && opts?.sessionId) {
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const path = `${opts.companyId}/brand-audit/${opts.sessionId}/brand-audit-scorecard.pdf`;
      await supabase.storage
        .from("diagnostic-materials")
        .upload(path, blob, {
          cacheControl: "3600",
          upsert: true,
          contentType: "application/pdf",
        });
    } catch (err) {
      captureError(err, { source: 'BrandAuditPdf', operation: 'uploadPdf' });
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `auditoria-de-marca-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Export the doc component for server-side PDF generation
export { BrandAuditPdfDoc };
