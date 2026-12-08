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
  G,
  Line,
  Polygon,
  Circle,
  Rect,
  Image,
} from "@react-pdf/renderer";
import type { AiInsightsReport, StatusMaturidade } from "@/types/devolutiva";
import { normalizeInsight360Report } from "@/lib/devolutiva-normalize";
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

// ── Page size (16:9 widescreen) ──────────────────────────
const PAGE_16_9: [number, number] = [960, 540];

// ── Brand Colors ──────────────────────────────────────────
const BORDEAUX = "#93000E";
const GREY = "#686868";
const WHITE = "#ffffff";
const LIGHT_BG = "#f5f5f5";
const BORDER = "#e0e0e0";
const TEXT_DARK = "#1a1a1a";
const TEXT_MED = "#555555";
const TEXT_LIGHT = "#888888";
const BORDEAUX_LIGHT = "#f2e0e2";
const GREY_LIGHT = "#f2f2f2";

const STATUS_COLORS: Record<StatusMaturidade, { bg: string; text: string }> = {
  critico: { bg: BORDEAUX, text: WHITE },
  maior_gap: { bg: BORDEAUX, text: WHITE },
  alerta: { bg: BORDEAUX, text: WHITE },
  em_desenvolvimento: { bg: GREY, text: WHITE },
  estruturado: { bg: GREY, text: WHITE },
};

const STATUS_LABELS: Record<StatusMaturidade, string> = {
  critico: "Crítico",
  maior_gap: "Maior GAP",
  alerta: "Alerta",
  em_desenvolvimento: "Em Desenv.",
  estruturado: "Estruturado",
};

const RANKING_COLORS = [BORDEAUX, GREY, BORDEAUX, GREY, BORDEAUX];
const GANTT_COLORS = [BORDEAUX, GREY, BORDEAUX, GREY, BORDEAUX];

// ── Styles ────────────────────────────────────────────────
const s = StyleSheet.create({
  page: {
    flexDirection: "row",
    fontSize: 10,
    fontFamily: "Sora",
    color: TEXT_DARK,
    backgroundColor: LIGHT_BG,
    minHeight: PAGE_16_9[1],
  },
  sidebar: {
    width: 180,
    backgroundColor: BORDEAUX,
    padding: 18,
    paddingTop: 40,
    justifyContent: "flex-start",
  },
  sidebarTitle: {
    fontFamily: "Sora", fontWeight: 700,
    color: WHITE,
    fontSize: 18,
    lineHeight: 1.3,
  },
  sidebarUnderline: {
    width: 40,
    height: 3,
    backgroundColor: "#5a0008",
    marginTop: 14,
  },
  content: {
    flex: 1,
    padding: 28,
    paddingTop: 28,
    overflow: "hidden",
  },
  pageTitle: {
    fontFamily: "Sora", fontWeight: 700,
    fontSize: 20,
    color: BORDEAUX,
    marginBottom: 14,
    lineHeight: 1.2,
  },
  sectionLabel: {
    fontSize: 9,
    fontFamily: "Sora", fontWeight: 700,
    color: GREY,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4,
  },
  bodyText: {
    fontSize: 10,
    lineHeight: 1.5,
    color: TEXT_MED,
    textAlign: "justify",
    marginBottom: 10,
  },
  tableHeader: {
    flexDirection: "row",
    borderBottom: `1 solid ${BORDEAUX}`,
    paddingBottom: 6,
    marginBottom: 2,
  },
  tableHeaderText: {
    fontSize: 9,
    fontFamily: "Sora", fontWeight: 700,
    color: BORDEAUX,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingRight: 6,
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 7,
    borderBottom: `0.5 solid ${BORDER}`,
    alignItems: "center",
  },
  tableCell: {
    fontSize: 9,
    color: TEXT_DARK,
    paddingRight: 6,
  },
  callout: {
    borderLeft: `3 solid ${BORDEAUX}`,
    backgroundColor: BORDEAUX_LIGHT,
    padding: 12,
    borderRadius: 2,
    marginTop: 10,
  },
  calloutGold: {
    borderLeft: `3 solid ${GREY}`,
    backgroundColor: GREY_LIGHT,
    padding: 12,
    borderRadius: 2,
    marginTop: 10,
  },
  fieldGroup: {
    borderLeft: `2 solid ${GREY}`,
    paddingLeft: 10,
    paddingVertical: 4,
  },
  fieldLabel: {
    fontSize: 8,
    fontFamily: "Sora", fontWeight: 700,
    color: TEXT_LIGHT,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  fieldValue: {
    fontSize: 11,
    color: TEXT_DARK,
  },
  kpiCard: {
    borderTop: `3 solid ${BORDEAUX}`,
    backgroundColor: WHITE,
    padding: 10,
    flex: 1,
    marginRight: 8,
  },
});

// ── Utility ───────────────────────────────────────────────
function fmtBR(value: number, decimals = 2): string {
  return value.toFixed(decimals).replace(".", ",");
}

// ── Sidebar ───────────────────────────────────────────────
function SlideSidebar({ title }: { title: string }) {
  return (
    <View style={s.sidebar}>
      <Text style={s.sidebarTitle}>{title}</Text>
      <View style={s.sidebarUnderline} />
      <Image src={brlLogo} style={{ position: "absolute", bottom: 18, left: 18, width: 100 }} />
    </View>
  );
}

// ── Page Logo (bottom-right, inside content area) ────────
function PageLogo() {
  return (
    <View style={{ position: "absolute", bottom: 10, right: 10 }}>
      <Image src={vanguardLogo} style={{ width: 50 }} />
    </View>
  );
}

// ── Foco Estratégico Bar ──────────────────────────────────
function FocoBar({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ backgroundColor: BORDEAUX, padding: 18, marginTop: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Text style={{ fontSize: 10, fontFamily: "Sora", fontWeight: 700, color: WHITE, textTransform: "uppercase", letterSpacing: 1 }}>
        {label}
      </Text>
      <Text style={{ fontSize: 20, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>
        {value}
      </Text>
    </View>
  );
}

// ── Radar Chart (red fill + dashed blue threshold) ────────
function RadarChart({ radar, threshold }: { radar: Array<{ area: string; nota: number }>; threshold: number }) {
  const w = 320;
  const h = 340;
  const cx = w / 2;
  const cy = 152;
  const radius = 105;
  const n = radar.length;
  if (n === 0) return null;
  const step = (2 * Math.PI) / n;
  const start = -Math.PI / 2;

  const pt = (i: number, value: number): [number, number] => {
    const a = start + i * step;
    const d = (value / 5) * radius;
    return [cx + d * Math.cos(a), cy + d * Math.sin(a)];
  };
  const toStr = (pts: [number, number][]) =>
    pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  const gridLevels = [1, 2, 3, 4, 5];
  const dataPoints = radar.map((_, i) => pt(i, radar[i].nota));
  const thresholdPoints = radar.map((_, i) => pt(i, threshold));

  return (
    <View style={{ alignItems: "center" }}>
      <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK, textAlign: "center", marginBottom: 4 }}>
        Radar de Maturidade Empresarial
      </Text>
      <Svg width={w} height={h + 24} viewBox={`0 0 ${w} ${h + 24}`}>
        {gridLevels.map((lvl) => (
          <Polygon
            key={`g${lvl}`}
            points={toStr(Array.from({ length: n }, (_, i) => pt(i, lvl)))}
            stroke="#ccc"
            strokeWidth={0.5}
            fill="none"
          />
        ))}
        {Array.from({ length: n }, (_, i) => {
          const [ex, ey] = pt(i, 5);
          return <Line key={`a${i}`} x1={cx} y1={cy} x2={ex} y2={ey} stroke="#ddd" strokeWidth={0.5} />;
        })}
        {/* Grid level labels */}
        {gridLevels.map((lvl) => {
          const [, y] = pt(0, lvl);
          return (
            <Text key={`gl${lvl}`} x={cx + 4} y={y + 3} fill={TEXT_LIGHT} style={{ fontSize: 6 }}>
              {lvl}
            </Text>
          );
        })}
        <Polygon points={toStr(thresholdPoints)} fill="none" stroke={BORDEAUX} strokeWidth={1} strokeDasharray="4,3" />
        <Polygon points={toStr(dataPoints)} fill={BORDEAUX} fillOpacity={0.25} stroke={BORDEAUX} strokeWidth={1.5} />
        {dataPoints.map(([x, y], i) => (
          <Circle key={`d${i}`} cx={x} cy={y} r={2.5} fill={BORDEAUX} />
        ))}
        {radar.map((item, i) => {
          const a = start + i * step;
          const ld = radius + 22;
          const lx = cx + ld * Math.cos(a);
          const ly = cy + ld * Math.sin(a);
          const cos = Math.cos(a);
          const anchor = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
          return (
            <G key={`l${i}`}>
              <Text x={lx} y={ly} textAnchor={anchor} fill={TEXT_DARK} style={{ fontSize: 7, fontFamily: "Sora", fontWeight: 700 }}>
                {item.area}
              </Text>
              <Text x={lx} y={ly + 10} textAnchor={anchor} fill={BORDEAUX} style={{ fontSize: 7, fontFamily: "Sora", fontWeight: 700 }}>
                {fmtBR(item.nota)}
              </Text>
            </G>
          );
        })}
        {/* Legend */}
        <Line x1={w - 100} y1={h + 4} x2={w - 86} y2={h + 4} stroke={BORDEAUX} strokeWidth={1} strokeDasharray="3,2" />
        <Text x={w - 82} y={h + 7} fill={TEXT_LIGHT} style={{ fontSize: 6 }}>Nível Estruturado ({fmtBR(threshold, 1)})</Text>
        <Line x1={w - 100} y1={h + 14} x2={w - 86} y2={h + 14} stroke={BORDEAUX} strokeWidth={1.5} />
        <Text x={w - 82} y={h + 17} fill={TEXT_LIGHT} style={{ fontSize: 6 }}>Maturidade Atual</Text>
      </Svg>
    </View>
  );
}

// ── Grouped Bar Chart (Análise de GAP) ────────────────────
function GroupedBarChart({ data }: { data: Array<{ area: string; maturidade: number; gap: number }> }) {
  const w = 500;
  const h = 150;
  const ml = 50;
  const mt = 16;
  const mb = 24;
  const mr = 20;
  const chartW = w - ml - mr;
  const chartH = h - mt - mb;
  const maxVal = 4.5;
  const groupW = chartW / data.length;
  const barW = groupW * 0.3;
  const barGap = groupW * 0.08;

  return (
    <View style={{ alignItems: "center", marginBottom: 4 }}>
      <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK, textAlign: "center", marginBottom: 2 }}>
        Maturidade Atual vs. GAP de Melhoria por Área
      </Text>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        {/* Y axis grid */}
        {[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].map((v) => {
          const y = mt + chartH - (v / maxVal) * chartH;
          return (
            <G key={`y${v}`}>
              <Line x1={ml} y1={y} x2={w - mr} y2={y} stroke="#e8e8e8" strokeWidth={0.5} />
              <Text x={ml - 6} y={y + 3} textAnchor="end" fill={TEXT_LIGHT} style={{ fontSize: 6 }}>{v.toFixed(1)}</Text>
            </G>
          );
        })}
        {/* Bars */}
        {data.map((item, i) => {
          const gx = ml + i * groupW + groupW * 0.15;
          const baseline = mt + chartH;
          const mH = (item.maturidade / maxVal) * chartH;
          const gH = (item.gap / maxVal) * chartH;
          return (
            <G key={`b${i}`}>
              <Rect x={gx} y={baseline - mH} width={barW} height={mH} fill={BORDEAUX} />
              <Text x={gx + barW / 2} y={baseline - mH - 4} textAnchor="middle" fill={BORDEAUX} style={{ fontSize: 7, fontFamily: "Sora", fontWeight: 700 }}>
                {fmtBR(item.maturidade)}
              </Text>
              <Rect x={gx + barW + barGap} y={baseline - gH} width={barW} height={gH} fill={GREY} />
              <Text x={gx + barW + barGap + barW / 2} y={baseline - gH - 4} textAnchor="middle" fill={GREY} style={{ fontSize: 7, fontFamily: "Sora", fontWeight: 700 }}>
                {fmtBR(item.gap)}
              </Text>
              <Text x={gx + barW + barGap / 2} y={baseline + 12} textAnchor="middle" fill={TEXT_DARK} style={{ fontSize: 7 }}>
                {item.area}
              </Text>
            </G>
          );
        })}
        {/* Legend */}
        <Rect x={w - 130} y={4} width={10} height={8} fill={BORDEAUX} />
        <Text x={w - 116} y={11} fill={TEXT_DARK} style={{ fontSize: 7 }}>Maturidade Atual</Text>
        <Rect x={w - 130} y={16} width={10} height={8} fill={GREY} />
        <Text x={w - 116} y={23} fill={TEXT_DARK} style={{ fontSize: 7 }}>GAP de Melhoria</Text>
      </Svg>
    </View>
  );
}

// ── Risk Bar Chart (Pontos Críticos) ──────────────────────
function RiskBarChart({ pontos }: { pontos: Array<{ titulo: string; risco: number }> }) {
  const w = 708;
  const barH = 18;
  const gap = 5;
  // Left margin grows to fit the longest category label (fontSize 7 Helvetica,
  // ~4px/char, slightly conservative to avoid clipping) but is capped so the bars
  // stay readable; any label still exceeding the budget is truncated with an
  // ellipsis so nothing spills past x=0 and gets clipped by the SVG left edge.
  const labelPad = 8;
  const charW = 4;
  const longestTitulo = pontos.reduce((m, p) => Math.max(m, (p.titulo || "").length), 0);
  const ml = Math.min(300, Math.max(180, Math.ceil(longestTitulo * charW + labelPad + 4)));
  const maxLabelChars = Math.max(8, Math.floor((ml - labelPad) / charW));
  const clampTitulo = (s: string) =>
    (s || "").length > maxLabelChars ? `${(s || "").slice(0, maxLabelChars - 1).trimEnd()}…` : s || "";
  const chartW = w - ml - 60;
  const barsH = pontos.length * (barH + gap);
  const axisY = 14 + barsH + 4;
  const h = axisY + 12;
  const threshold = 7;
  const maxR = 10;
  const riskColor = (r: number) => (r >= 8 ? BORDEAUX : GREY);

  return (
    <View style={{ marginBottom: 4 }}>
      <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK, marginBottom: 4 }}>
        Nível de Risco dos Pontos Críticos (0-10)
      </Text>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        {/* Threshold dashed line */}
        {(() => {
          const x = ml + (threshold / maxR) * chartW;
          return (
            <G>
              <Line x1={x} y1={0} x2={x} y2={axisY - 4} stroke={TEXT_LIGHT} strokeWidth={0.5} strokeDasharray="3,2" />
              <Text x={x + 4} y={10} fill={TEXT_LIGHT} style={{ fontSize: 6 }}>Limiar ({threshold})</Text>
            </G>
          );
        })()}
        {pontos.map((p, i) => {
          const y = 14 + i * (barH + gap);
          const bw = (p.risco / maxR) * chartW;
          return (
            <G key={`r${i}`}>
              <Text x={ml - labelPad} y={y + barH / 2 + 3} textAnchor="end" fill={TEXT_DARK} style={{ fontSize: 7 }}>{clampTitulo(p.titulo)}</Text>
              <Rect x={ml} y={y} width={bw} height={barH} fill={riskColor(p.risco)} rx={2} />
              <Text x={ml + bw + 4} y={y + barH / 2 + 3} fill={TEXT_DARK} style={{ fontSize: 7, fontFamily: "Sora", fontWeight: 700 }}>
                {fmtBR(p.risco, 1)}
              </Text>
            </G>
          );
        })}
        {/* X axis */}
        {[0, 2, 4, 6, 8, 10].map((v) => {
          const x = ml + (v / maxR) * chartW;
          return <Text key={`x${v}`} x={x} y={axisY + 6} textAnchor="middle" fill={TEXT_LIGHT} style={{ fontSize: 6 }}>{v}</Text>;
        })}
      </Svg>
    </View>
  );
}

// ── Gantt Chart (Cronograma) ──────────────────────────────
function GanttChart({ fases }: { fases: Array<{ fase: number; nome: string; periodo: string; foco: string }> }) {
  const parseMonths = (periodo: string): [number, number] => {
    const nums = periodo.match(/\d+/g);
    if (nums && nums.length >= 2) return [parseInt(nums[0]), parseInt(nums[nums.length - 1])];
    if (nums && nums.length === 1) return [parseInt(nums[0]), parseInt(nums[0])];
    return [1, 1];
  };
  const w = 708;
  const barH = 20;
  const rowGap = 8;
  const ml = 10;
  const mr = 10;
  const chartW = w - ml - mr;
  const totalM = 9;
  const rows = [...fases].reverse();
  const h = rows.length * (barH + rowGap) + 34;

  return (
    <View style={{ marginBottom: 6 }}>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        {Array.from({ length: totalM }, (_, i) => {
          const month = i + 1;
          const x = ml + (i / (totalM - 1)) * chartW;
          return (
            <G key={`m${month}`}>
              <Line x1={x} y1={0} x2={x} y2={h - 18} stroke="#c0c0c0" strokeWidth={1} strokeDasharray="2,2" />
              <Text x={x} y={h - 6} textAnchor="middle" fill={TEXT_LIGHT} style={{ fontSize: 6 }}>M{month}</Text>
            </G>
          );
        })}
        {rows.map((fase, i) => {
          const [startM, endM] = parseMonths(fase.periodo);
          const y = 6 + i * (barH + rowGap);
          const x = ml + ((startM - 1) / (totalM - 1)) * chartW;
          const bw = Math.max(((endM - startM) / (totalM - 1)) * chartW, 20);
          const color = GANTT_COLORS[(fases.length - 1 - i) % GANTT_COLORS.length];
          return (
            <G key={`f${fase.fase}`}>
              <Rect x={x} y={y} width={bw} height={barH} fill={color} rx={2} />
              <Text x={x + bw / 2} y={y + barH / 2 + 3} textAnchor="middle" fill={WHITE} style={{ fontSize: 6, fontFamily: "Sora", fontWeight: 700 }}>
                Mês {startM}–{endM}
              </Text>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

// ── Ranking Bar Chart (values INSIDE bars) ────────────────
function RankingBars({ items }: { items: Array<{ area: string; indice: number }> }) {
  const w = 708;
  const barH = 32;
  const gap = 10;
  const ml = 120;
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
              {/* Full background bar */}
              <Rect x={ml} y={y} width={chartW} height={barH} fill="#e8e8e8" rx={2} />
              {/* Value bar */}
              <Rect x={ml} y={y} width={bw} height={barH} fill={color} rx={2} />
              {/* Value label inside bar */}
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

// ══════════════════════════════════════════════════════════
// MAIN DOCUMENT
// ══════════════════════════════════════════════════════════

interface DevolutivaPdfDocProps {
  aiReport: AiInsightsReport | null;
  companyName: string;
}

export function DevolutivaPdfDoc({ aiReport, companyName }: DevolutivaPdfDocProps) {
  if (!aiReport) return <Document><Page size={PAGE_16_9}><Text>No report data</Text></Page></Document>;
  const r = normalizeInsight360Report(aiReport.report);
  const parsedDate = new Date(r.capa.data);
  const year = isNaN(parsedDate.getTime()) ? new Date().getFullYear() : parsedDate.getFullYear();

  return (
    <Document>
      {/* ═══ PAGE 1: CAPA (split layout) ═══ */}
      <Page size={PAGE_16_9} style={{ flexDirection: "row", fontFamily: "Sora", minHeight: PAGE_16_9[1] }} wrap={false}>
        {/* Left navy panel ~35% */}
        <View style={{ width: "35%", backgroundColor: BORDEAUX, padding: 30, paddingTop: 40, justifyContent: "flex-start" }}>
          <Text style={{ fontFamily: "Sora", fontWeight: 700, color: WHITE, fontSize: 18, lineHeight: 1.4 }}>
            Diagnóstico{"\n"}Estratégico{"\n"}{year}
          </Text>
          <Image src={brlLogo} style={{ position: "absolute", bottom: 18, left: 18, width: 100 }} />
        </View>
        {/* Right content panel ~65% */}
        <View style={{ width: "65%", backgroundColor: LIGHT_BG, padding: 50, justifyContent: "center" }}>
          <Image src={vanguardLogo} style={{ width: 200, marginBottom: 24 }} />
          <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 44, color: BORDEAUX, lineHeight: 1.15, marginBottom: 14 }}>
            {r.capa.empresa}
          </Text>
          <View style={{ borderLeft: `3 solid ${GREY}`, paddingLeft: 14, marginBottom: 30 }}>
            <Text style={{ fontFamily: "Sora", fontWeight: 400, fontSize: 16, color: TEXT_MED, lineHeight: 1.4 }}>
              {r.capa.subtitulo}
            </Text>
          </View>
          <View style={{ marginTop: 20 }}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
              <View style={{ width: 6, height: 6, backgroundColor: GREY, marginRight: 8 }} />
              <Text style={{ fontSize: 10, color: TEXT_MED }}>Consultoria {r.capa.marca}</Text>
            </View>
          </View>
        </View>
      </Page>

      {/* ═══ PAGE 2: PERFIL DA EMPRESA ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Perfil da\nEmpresa"} />
        <View style={s.content}>
          <Text style={{ ...s.pageTitle, marginBottom: 12 }}>Quem é a {r.capa.empresa}?</Text>
          <Text style={{ ...s.bodyText, fontSize: 10, lineHeight: 1.5, marginBottom: 10 }}>{r.perfil_empresa.descricao}</Text>

          {/* 2x3 grid with gold left borders */}
          <View style={{ flexDirection: "row", marginBottom: 8, marginTop: 6 }}>
            <View style={{ flex: 1, marginRight: 20 }}>
              <View style={{ ...s.fieldGroup, marginBottom: 10, paddingVertical: 5 }}>
                <Text style={{ ...s.fieldLabel, fontSize: 9 }}>Proprietário</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12 }}>{r.perfil_empresa.proprietario}</Text>
              </View>
              <View style={{ ...s.fieldGroup, marginBottom: 10, paddingVertical: 5 }}>
                <Text style={{ ...s.fieldLabel, fontSize: 9 }}>Segmento</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12 }}>{r.perfil_empresa.segmento}</Text>
              </View>
              <View style={{ ...s.fieldGroup, paddingVertical: 5 }}>
                <Text style={{ ...s.fieldLabel, fontSize: 9 }}>Localização</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12 }}>{r.perfil_empresa.localizacao || "Não informado"}</Text>
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ ...s.fieldGroup, marginBottom: 10, paddingVertical: 5 }}>
                <Text style={{ ...s.fieldLabel, fontSize: 9 }}>Faturamento Médio</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12, fontFamily: "Sora", fontWeight: 700 }}>{r.perfil_empresa.faturamento_medio}</Text>
              </View>
              <View style={{ ...s.fieldGroup, marginBottom: 10, paddingVertical: 5 }}>
                <Text style={{ ...s.fieldLabel, fontSize: 9 }}>Momento Estratégico</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12, fontFamily: "Sora", fontWeight: 700 }}>{r.perfil_empresa.momento_estrategico}</Text>
              </View>
              <View style={{ ...s.fieldGroup, paddingVertical: 5 }}>
                <Text style={{ ...s.fieldLabel, fontSize: 9 }}>Classificação Geral</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX }}>{r.perfil_empresa.classificacao_geral}</Text>
              </View>
            </View>
          </View>

          {/* Quote box */}
          <View style={{ backgroundColor: BORDEAUX_LIGHT, borderLeft: `3 solid ${BORDEAUX}`, padding: 12, marginTop: 6 }}>
            <Text style={{ fontSize: 10, color: TEXT_MED, lineHeight: 1.5, textAlign: "justify" }}>
              &ldquo;{r.perfil_empresa.citacao}&rdquo;
            </Text>
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 3: RESUMO EXECUTIVO ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Resumo\nExecutivo"} />
        <View style={{ ...s.content, justifyContent: "space-between" }}>
          <View>
            <Text style={{ ...s.pageTitle, marginBottom: 10 }}>{r.resumo_executivo.titulo}</Text>
            <Text style={{ ...s.bodyText, fontSize: 9, lineHeight: 1.5, marginBottom: 12 }}>{r.resumo_executivo.descricao}</Text>

            {/* Numbered points — large serif numbers */}
            {r.resumo_executivo.pontos_chave.map((ponto, i) => (
              <View key={i} style={{ flexDirection: "row", marginBottom: 10 }}>
                <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 24, color: GREY, width: 30, textAlign: "center" }}>
                  {i + 1}
                </Text>
                <Text style={{ flex: 1, fontSize: 9, color: TEXT_MED, lineHeight: 1.5, paddingTop: 4, textAlign: "justify" }}>{ponto}</Text>
              </View>
            ))}
          </View>

          {/* Nota Média bar at bottom */}
          <View style={{ borderLeft: `4 solid ${BORDEAUX}`, backgroundColor: BORDEAUX_LIGHT, padding: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "baseline" }}>
              <Text style={{ fontSize: 11, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, textTransform: "uppercase", letterSpacing: 1 }}>
                Nota Média Geral
              </Text>
              <Text style={{ fontSize: 8, color: TEXT_LIGHT, marginLeft: 8 }}>(Escala 0 a 5)</Text>
            </View>
            <Text style={{ fontSize: 30, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX }}>
              {fmtBR(r.resumo_executivo.nota_media_geral)}
            </Text>
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 4: PRIORIZAÇÃO MATEMÁTICA ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Priorização\nMatemática"} />
        <View style={s.content}>
          <Text style={s.pageTitle}>{r.priorizacao_matematica.titulo || "Onde Investir Primeiro? A Matemática Responde"}</Text>

          {/* Formula box */}
          <View style={{ borderLeft: `3 solid ${BORDEAUX}`, backgroundColor: BORDEAUX_LIGHT, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 16 }}>
            <Text style={{ fontSize: 11, color: TEXT_MED }}>
              <Text style={{ fontFamily: "Sora", fontWeight: 700, color: GREY }}>Fórmula: </Text>
              Índice de Prioridade = (5 – Nota Atual) × Peso Estratégico
            </Text>
          </View>

          {/* Table */}
          <View style={{ ...s.tableHeader, paddingBottom: 6 }}>
            <Text style={{ ...s.tableHeaderText, flex: 2, fontSize: 9 }}>Área Funcional</Text>
            <Text style={{ ...s.tableHeaderText, flex: 1, fontSize: 9, textAlign: "center" }}>Maturidade</Text>
            <Text style={{ ...s.tableHeaderText, flex: 1, fontSize: 9, textAlign: "center" }}>Status</Text>
            <Text style={{ ...s.tableHeaderText, flex: 0.6, fontSize: 9, textAlign: "center" }}>Peso</Text>
            <Text style={{ ...s.tableHeaderText, flex: 0.8, fontSize: 9, textAlign: "center" }}>GAP</Text>
            <Text style={{ ...s.tableHeaderText, flex: 0.8, fontSize: 9, textAlign: "center" }}>Índice</Text>
            <Text style={{ ...s.tableHeaderText, flex: 0.6, fontSize: 9, textAlign: "center" }}>Ranking</Text>
          </View>
          {r.priorizacao_matematica.tabela.map((linha, i) => {
            const sc = STATUS_COLORS[linha.status] || STATUS_COLORS.alerta;
            return (
              <View key={i} style={{ ...s.tableRow, paddingVertical: 8 }}>
                <Text style={{ ...s.tableCell, flex: 2, fontSize: 10 }}>{linha.area}</Text>
                <Text style={{ ...s.tableCell, flex: 1, fontSize: 10, textAlign: "center" }}>{fmtBR(linha.maturidade)}</Text>
                <View style={{ flex: 1, alignItems: "center" }}>
                  <View style={{ backgroundColor: sc.bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ fontSize: 8, fontFamily: "Sora", fontWeight: 700, color: sc.text }}>{STATUS_LABELS[linha.status] || linha.status}</Text>
                  </View>
                </View>
                <Text style={{ ...s.tableCell, flex: 0.6, fontSize: 10, textAlign: "center" }}>{linha.peso}</Text>
                <Text style={{ ...s.tableCell, flex: 0.8, fontSize: 10, textAlign: "center" }}>{fmtBR(linha.gap)}</Text>
                <Text style={{ ...s.tableCell, flex: 0.8, fontSize: 10, textAlign: "center", fontFamily: "Sora", fontWeight: 700, color: BORDEAUX }}>{fmtBR(linha.indice)}</Text>
                <Text style={{ ...s.tableCell, flex: 0.6, fontSize: 10, textAlign: "center", fontFamily: "Sora", fontWeight: 700 }}>#{linha.ranking}</Text>
              </View>
            );
          })}

          <View style={{ backgroundColor: BORDEAUX, padding: 14, marginTop: 12, flexDirection: "column", gap: 4 }}>
            <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: WHITE, textTransform: "uppercase", letterSpacing: 1, opacity: 0.85 }}>
              Foco Estratégico Anual
            </Text>
            <Text style={{ fontSize: 15, fontFamily: "Sora", fontWeight: 700, color: WHITE, lineHeight: 1.25 }}>
              {r.priorizacao_matematica.foco_estrategico} ({fmtBR(r.priorizacao_matematica.foco_estrategico_indice)})
            </Text>
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 5: RANKING DE URGÊNCIA ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Ranking de\nUrgência"} />
        <View style={s.content}>
          <Text style={s.pageTitle}>{r.ranking_urgencia.titulo || "Ranking de Urgência de Intervenção"}</Text>
          <Text style={{ ...s.bodyText, fontSize: 9, lineHeight: 1.4, marginBottom: 8 }}>{r.ranking_urgencia.descricao}</Text>

          <RankingBars items={r.ranking_urgencia.ranking} />

          <View style={{ ...s.callout, marginTop: 8, padding: 10 }}>
            <Text style={s.sectionLabel}>Insight Estratégico</Text>
            <Text style={{ fontSize: 9, color: TEXT_MED, lineHeight: 1.4, textAlign: "justify" }}>
              &ldquo;{r.ranking_urgencia.insight_estrategico}&rdquo;
            </Text>
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 6: VISÃO 360° ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Visão\n360°"} />
        <View style={s.content}>
          <Text style={s.pageTitle}>{r.visao_360.titulo}</Text>

          {/* Two-column: text left, radar right */}
          <View style={{ flexDirection: "row" }}>
            {/* Left column: callout boxes */}
            <View style={{ flex: 1, marginRight: 14 }}>
              <View style={{ borderLeft: `3 solid ${GREY}`, backgroundColor: WHITE, padding: 10, marginBottom: 8 }}>
                <Text style={{ ...s.sectionLabel, color: GREY, fontSize: 8 }}>Diagnóstico Geral</Text>
                <Text style={{ fontSize: 8, color: TEXT_MED, lineHeight: 1.4, textAlign: "justify" }}>{r.visao_360.diagnostico_geral}</Text>
              </View>

              <View style={{ borderLeft: `3 solid ${GREY}`, backgroundColor: WHITE, padding: 10, marginBottom: 8 }}>
                <Text style={{ ...s.sectionLabel, color: GREY, fontSize: 8 }}>Maior GAP</Text>
                <Text style={{ fontSize: 11, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK }}>
                  {r.visao_360.maior_gap.area} ({fmtBR(r.visao_360.maior_gap.nota)})
                </Text>
                <Text style={{ fontSize: 8, color: TEXT_MED, marginTop: 2, lineHeight: 1.4 }}>{r.visao_360.maior_gap.descricao}</Text>
              </View>

              {/* Metrics row */}
              <View style={{ borderTop: `0.5 solid ${BORDER}`, paddingTop: 8, flexDirection: "row", marginTop: 4 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 8, color: TEXT_LIGHT, textTransform: "uppercase", letterSpacing: 0.5 }}>Média Geral</Text>
                  <Text style={{ fontSize: 22, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX }}>{fmtBR(r.visao_360.media_geral)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 8, color: TEXT_LIGHT, textTransform: "uppercase", letterSpacing: 0.5 }}>Meta Mínima</Text>
                  <Text style={{ fontSize: 22, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX }}>{fmtBR(r.visao_360.meta_minima)}</Text>
                </View>
              </View>
            </View>

            {/* Right column: radar chart */}
            <View style={{ width: 300 }}>
              <RadarChart radar={r.visao_360.radar} threshold={r.visao_360.meta_minima} />
            </View>
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 7: ANÁLISE DE GAP ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Análise\nde GAP"} />
        <View style={s.content}>
          <Text style={{ ...s.pageTitle, marginBottom: 6 }}>{r.analise_gap.titulo}</Text>

          <GroupedBarChart data={r.analise_gap.tabela.map((l) => ({ area: l.area, maturidade: l.maturidade, gap: l.gap }))} />

          {/* Table below chart */}
          <View style={{ ...s.tableHeader, marginTop: 2, paddingBottom: 3 }}>
            <Text style={{ ...s.tableHeaderText, flex: 1.2, fontSize: 8 }}>Área</Text>
            <Text style={{ ...s.tableHeaderText, flex: 0.6, fontSize: 8, textAlign: "center" }}>Matur.</Text>
            <Text style={{ ...s.tableHeaderText, flex: 0.6, fontSize: 8, textAlign: "center" }}>GAP</Text>
            <Text style={{ ...s.tableHeaderText, flex: 3.5, fontSize: 8 }}>Observação</Text>
          </View>
          {r.analise_gap.tabela.map((linha, i) => (
            <View key={i} style={{ ...s.tableRow, paddingVertical: 2 }}>
              <Text style={{ ...s.tableCell, flex: 1.2, fontSize: 8, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX }}>{linha.area}</Text>
              <Text style={{ ...s.tableCell, flex: 0.6, fontSize: 8, textAlign: "center" }}>{fmtBR(linha.maturidade)}</Text>
              <Text style={{ ...s.tableCell, flex: 0.6, fontSize: 8, textAlign: "center", fontFamily: "Sora", fontWeight: 700 }}>{fmtBR(linha.gap)}</Text>
              <View style={{ flex: 3.5 }}><Text style={{ ...s.tableCell, fontSize: 7, color: TEXT_MED, lineHeight: 1.3 }}>{linha.observacao}</Text></View>
            </View>
          ))}
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 8: PONTOS CRÍTICOS ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Pontos\nCríticos"} />
        <View style={s.content}>
          <Text style={{ ...s.pageTitle, marginBottom: 16 }}>{r.pontos_criticos.titulo}</Text>

          <RiskBarChart pontos={r.pontos_criticos.pontos.map((p) => ({ titulo: p.titulo, risco: p.risco }))} />

          {/* 2x3 detail cards */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 2 }}>
            {r.pontos_criticos.pontos.map((ponto, i) => (
              <View key={i} style={{ width: "48%", marginRight: i % 2 === 0 ? "4%" : 0, marginBottom: 3 }}>
                <View style={{ borderLeft: `3 solid ${ponto.risco >= 8 ? BORDEAUX : GREY}`, backgroundColor: WHITE, padding: 6 }}>
                  <Text style={{ fontSize: 8, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, marginBottom: 1 }}>
                    {i + 1}. {ponto.titulo}
                  </Text>
                  <Text style={{ fontSize: 7, color: TEXT_MED, lineHeight: 1.3, textAlign: "justify" }}>{ponto.descricao}</Text>
                  <Text style={{ fontSize: 7, fontFamily: "Sora", fontWeight: 700, color: TEXT_LIGHT }}>
                    RISCO: {fmtBR(ponto.risco, 1)}/10 ({ponto.nivel})
                  </Text>
                </View>
              </View>
            ))}
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 9: CONTRADIÇÕES ESTRUTURAIS ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Contradições\nEstruturais"} />
        <View style={s.content}>
          <Text style={{ ...s.pageTitle, marginBottom: 10 }}>{r.contradicoes.titulo || "Contradições que Travam o Crescimento"}</Text>

          <View style={{ flexDirection: "row", flex: 1 }}>
            {/* Internas */}
            {r.contradicoes.internas.length > 0 && (
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={{ ...s.sectionLabel, marginBottom: 6, fontSize: 8 }}>Contradições Internas</Text>
                {r.contradicoes.internas.map((c, i) => (
                  <View key={i} style={{ backgroundColor: WHITE, borderLeft: `3 solid ${GREY}`, padding: 8, marginBottom: 6 }}>
                    <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, marginBottom: 3 }}>{c.area}</Text>
                    <Text style={{ fontSize: 7.5, color: TEXT_MED, lineHeight: 1.4, textAlign: "justify" }}>{c.evidencia}</Text>
                    <Text style={{ fontSize: 7, color: TEXT_LIGHT, marginTop: 3, textAlign: "justify" }}>{c.interpretacao}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Cruzadas */}
            {r.contradicoes.cruzadas.length > 0 && (
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={{ ...s.sectionLabel, marginBottom: 6, fontSize: 8 }}>Contradições Cruzadas</Text>
                {r.contradicoes.cruzadas.map((c, i) => (
                  <View key={i} style={{ backgroundColor: WHITE, borderLeft: `3 solid ${BORDEAUX}`, padding: 8, marginBottom: 6 }}>
                    <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, marginBottom: 3 }}>
                      {c.area_a} × {c.area_b}
                    </Text>
                    <Text style={{ fontSize: 7.5, color: TEXT_MED, lineHeight: 1.4, textAlign: "justify" }}>{c.evidencia}</Text>
                    <Text style={{ fontSize: 7, color: BORDEAUX, marginTop: 3 }}>Risco: {c.risco}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Percepção Inflada */}
            {r.contradicoes.percepcao_inflada.length > 0 && (
              <View style={{ flex: 1 }}>
                <Text style={{ ...s.sectionLabel, marginBottom: 6, fontSize: 8 }}>Percepção Inflada</Text>
                {r.contradicoes.percepcao_inflada.map((c, i) => (
                  <View key={i} style={{ backgroundColor: GREY_LIGHT, borderLeft: `3 solid ${GREY}`, padding: 8, marginBottom: 6 }}>
                    <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, marginBottom: 3 }}>{c.area}</Text>
                    <Text style={{ fontSize: 7.5, color: TEXT_MED, lineHeight: 1.4, textAlign: "justify" }}>{c.pontos_criticos}</Text>
                    <Text style={{ fontSize: 7, color: TEXT_LIGHT, marginTop: 3 }}>Impacto: {c.impacto}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 10: DIAGNÓSTICO COMPLETO ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Diagnóstico\nCompleto"} />
        <View style={s.content}>
          <Text style={s.pageTitle}>{r.diagnostico_completo.titulo || "Diagnóstico Completo: Risco → Causa → Solução"}</Text>

          {/* Table header */}
          <View style={{ backgroundColor: BORDEAUX, flexDirection: "row", paddingVertical: 6, paddingHorizontal: 8, marginBottom: 1 }}>
            <Text style={{ flex: 1.5, fontSize: 7, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>Ponto Crítico</Text>
            <Text style={{ flex: 1.5, fontSize: 7, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>Risco Principal</Text>
            <Text style={{ flex: 1.5, fontSize: 7, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>Causa Raiz</Text>
            <Text style={{ flex: 2, fontSize: 7, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>Solução Imediata</Text>
          </View>
          {r.diagnostico_completo.tabela.map((linha, i) => (
            <View key={i} style={{ flexDirection: "row", paddingVertical: 4, paddingHorizontal: 8, borderBottom: `0.5 solid ${BORDER}`, backgroundColor: i % 2 === 0 ? WHITE : LIGHT_BG }}>
              <View style={{ flex: 1.5, paddingRight: 4 }}><Text style={{ fontSize: 7, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, lineHeight: 1.3 }}>{linha.ponto_critico}</Text></View>
              <View style={{ flex: 1.5, paddingRight: 4 }}><Text style={{ fontSize: 7, color: TEXT_MED, lineHeight: 1.3 }}>{linha.risco_principal}</Text></View>
              <View style={{ flex: 1.5, paddingRight: 4 }}><Text style={{ fontSize: 7, color: TEXT_MED, lineHeight: 1.3 }}>{linha.causa_raiz}</Text></View>
              <View style={{ flex: 2 }}><Text style={{ fontSize: 7, fontFamily: "Sora", fontWeight: 700, color: GREY, lineHeight: 1.3 }}>{linha.solucao_imediata}</Text></View>
            </View>
          ))}

          {/* Ação Imediata */}
          <View style={{ ...s.calloutGold, marginTop: 8, padding: 8 }}>
            <Text style={{ ...s.sectionLabel, color: BORDEAUX, fontSize: 8 }}>Ação Imediata (30 Dias)</Text>
            <Text style={{ fontSize: 8, color: TEXT_DARK, lineHeight: 1.3, textAlign: "justify" }}>{r.diagnostico_completo.acao_imediata_30_dias}</Text>
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 11: OBJETIVOS ANUAIS ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={`Objetivos\n${year}`} />
        <View style={s.content}>
          {/* Title with blue left border */}
          <View style={{ borderLeft: `3 solid ${BORDEAUX}`, paddingLeft: 14, marginBottom: 14 }}>
            <Text style={{ fontFamily: "Sora", fontWeight: 600, fontSize: 20, color: BORDEAUX, lineHeight: 1.3 }}>
              {r.objetivos_anuais.titulo || r.objetivos_anuais.objetivo_anual}
            </Text>
          </View>

          {/* Key Results */}
          <Text style={{ ...s.sectionLabel, marginBottom: 6 }}>Key Results (Resultados Chave)</Text>
          <View style={s.tableHeader}>
            <Text style={{ ...s.tableHeaderText, flex: 0.5, color: GREY }}>ID</Text>
            <Text style={{ ...s.tableHeaderText, flex: 3, color: GREY }}>Resultado Chave</Text>
            <Text style={{ ...s.tableHeaderText, flex: 1.5, color: GREY }}>Meta</Text>
          </View>
          {r.objetivos_anuais.key_results.map((kr) => (
            <View key={kr.id} style={s.tableRow}>
              <Text style={{ ...s.tableCell, flex: 0.5, fontFamily: "Sora", fontWeight: 700 }}>{kr.id}</Text>
              <View style={{ flex: 3 }}><Text style={{ ...s.tableCell, fontSize: 9 }}>{kr.descricao}</Text></View>
              <View style={{ flex: 1.5 }}><Text style={{ ...s.tableCell, fontFamily: "Sora", fontWeight: 700 }}>{kr.meta}</Text></View>
            </View>
          ))}

          {/* KPIs */}
          <Text style={{ ...s.sectionLabel, marginTop: 14, marginBottom: 8 }}>KPIs de Acompanhamento Mensal</Text>
          <View style={{ flexDirection: "row" }}>
            {r.objetivos_anuais.kpis.map((kpi, i) => (
              <View key={i} style={{ ...s.kpiCard, padding: 10, marginRight: i < r.objetivos_anuais.kpis.length - 1 ? 10 : 0 }}>
                <Text style={{ fontSize: 8, color: TEXT_LIGHT, marginBottom: 4 }}>{kpi.nome}</Text>
                <Text style={{ fontSize: 11, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX }}>{kpi.meta}</Text>
              </View>
            ))}
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 12: CRONOGRAMA ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Cronograma\nde\nImplementação"} />
        <View style={s.content}>
          <Text style={s.pageTitle}>{r.cronograma.titulo || "Plano de Ação em Ondas Sequenciais"}</Text>

          <GanttChart fases={r.cronograma.fases} />

          {/* Phase table */}
          <View style={{ ...s.tableHeader, marginTop: 4 }}>
            <Text style={{ ...s.tableHeaderText, flex: 1.5, fontSize: 8 }}>Fase</Text>
            <Text style={{ ...s.tableHeaderText, flex: 0.8, fontSize: 8 }}>Período</Text>
            <Text style={{ ...s.tableHeaderText, flex: 3.5, fontSize: 8 }}>Foco Principal</Text>
          </View>
          {r.cronograma.fases.map((fase, i) => (
            <View key={fase.fase} style={{ ...s.tableRow, paddingVertical: 4 }}>
              <View style={{ flex: 1.5 }}><Text style={{ ...s.tableCell, fontSize: 8, fontFamily: "Sora", fontWeight: 700 }}>{fase.fase}. {fase.nome}</Text></View>
              <Text style={{ ...s.tableCell, flex: 0.8, fontSize: 8 }}>{fase.periodo}</Text>
              <View style={{ flex: 3.5 }}><Text style={{ ...s.tableCell, fontSize: 7.5, color: TEXT_MED, lineHeight: 1.3 }}>{fase.foco}</Text></View>
            </View>
          ))}
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 13: CONCLUSÃO E DIRETRIZES ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Conclusão e\nDiretrizes"} />
        <View style={s.content}>
          <Text style={s.pageTitle}>{r.conclusao.titulo}</Text>
          <Text style={{ ...s.bodyText, fontSize: 9, lineHeight: 1.4, marginBottom: 10 }}>{r.conclusao.descricao}</Text>

          {/* Numbered directives */}
          {r.conclusao.diretrizes.map((diretriz, i) => (
            <View key={i} style={{ flexDirection: "row", marginBottom: 10 }}>
              <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 22, color: GREY, width: 28, textAlign: "center" }}>
                {i + 1}
              </Text>
              <View style={{ flex: 1, paddingTop: 3 }}>
                <Text style={{ fontSize: 10, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, marginBottom: 2 }}>
                  {diretriz.titulo}
                </Text>
                <Text style={{ fontSize: 8, color: TEXT_MED, lineHeight: 1.4, textAlign: "justify" }}>{diretriz.descricao}</Text>
              </View>
            </View>
          ))}

          {/* Resultado Esperado */}
          <View style={{ backgroundColor: BORDEAUX_LIGHT, borderLeft: `3 solid ${GREY}`, padding: 12, marginTop: 8 }}>
            <Text style={{ ...s.sectionLabel, color: GREY, fontSize: 9 }}>Resultado Esperado</Text>
            <Text style={{ fontSize: 9, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK, lineHeight: 1.4 }}>
              {r.conclusao.resultado_esperado}
            </Text>
          </View>

          <PageLogo />
        </View>
      </Page>
    </Document>
  );
}

export async function downloadDevolutivaPdf(
  aiReport: AiInsightsReport | null,
  companyName: string
) {
  const blob = await pdf(
    <DevolutivaPdfDoc aiReport={aiReport} companyName={companyName} />
  ).toBlob();

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `insight 360°-${companyName.replace(/\s+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
