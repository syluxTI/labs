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
import type { AnaliseVanguard } from "@/lib/vanguard-methodology";
import { ESTAGIO_LABELS, IMPACTO_PILARES } from "@/lib/vanguard-methodology";
import type { LeadData } from "@/hooks/useMiniQuiz";

const _brlLogoUrl = new URL("../../assets/brl-educacao.png", import.meta.url);
const brlLogo = _brlLogoUrl.protocol === "file:" ? _brlLogoUrl.pathname : _brlLogoUrl.href;
const _brlLabsLogoUrl = new URL("../../assets/brl-labs-logo.png", import.meta.url);
const brlLabsLogo = _brlLabsLogoUrl.protocol === "file:" ? _brlLabsLogoUrl.pathname : _brlLabsLogoUrl.href;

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
const PRIMARY = "#333333";
const ACCENT = "#EF8219";
const GREY = "#686868";
const WHITE = "#ffffff";
const LIGHT_BG = "#f5f5f5";
const BORDER = "#e0e0e0";
const TEXT_DARK = "#1a1a1a";
const TEXT_MED = "#555555";
const TEXT_LIGHT = "#888888";
const ACCENT_TINT = "#FDF0E2";

const RANKING_COLORS = [ACCENT, GREY, ACCENT, GREY, ACCENT];

const ESTAGIO_STATUS: Record<string, { label: string; bg: string; text: string }> = {
  sobrevivencia: { label: "Sobrevivência", bg: PRIMARY, text: WHITE },
  intuicao: { label: "Intuição", bg: PRIMARY, text: WHITE },
  estruturacao: { label: "Estruturação", bg: GREY, text: WHITE },
  escala: { label: "Escala", bg: GREY, text: WHITE },
};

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
    backgroundColor: PRIMARY,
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
    backgroundColor: ACCENT,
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
    color: PRIMARY,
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
    borderBottom: `1 solid ${PRIMARY}`,
    paddingBottom: 6,
    marginBottom: 2,
  },
  tableHeaderText: {
    fontSize: 9,
    fontFamily: "Sora", fontWeight: 700,
    color: PRIMARY,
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
});

// ── Utility ──────────────────────────────────────────────
function fmtBR(value: number, decimals = 2): string {
  return value.toFixed(decimals).replace(".", ",");
}

// ── Sidebar ──────────────────────────────────────────────
function SlideSidebar({ title }: { title: string }) {
  return (
    <View style={s.sidebar}>
      <Text style={s.sidebarTitle}>{title}</Text>
      <View style={s.sidebarUnderline} />
      <Image src={brlLogo} style={{ position: "absolute", bottom: 18, left: 18, width: 100 }} />
    </View>
  );
}

// ── Page Logo ────────────────────────────────────────────
function PageLogo() {
  return (
    <View style={{ position: "absolute", bottom: 10, right: 10 }}>
      <Image src={brlLabsLogo} style={{ width: 80 }} />
    </View>
  );
}

// ── Radar Chart ──────────────────────────────────────────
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
        {gridLevels.map((lvl) => {
          const [, y] = pt(0, lvl);
          return (
            <Text key={`gl${lvl}`} x={cx + 4} y={y + 3} fill={TEXT_LIGHT} style={{ fontSize: 6 }}>
              {lvl}
            </Text>
          );
        })}
        <Polygon points={toStr(thresholdPoints)} fill="none" stroke={PRIMARY} strokeWidth={1} strokeDasharray="4,3" />
        <Polygon points={toStr(dataPoints)} fill={PRIMARY} fillOpacity={0.15} stroke={ACCENT} strokeWidth={1.5} />
        {dataPoints.map(([x, y], i) => (
          <Circle key={`d${i}`} cx={x} cy={y} r={2.5} fill={ACCENT} />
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
              <Text x={lx} y={ly + 10} textAnchor={anchor} fill={ACCENT} style={{ fontSize: 7, fontFamily: "Sora", fontWeight: 700 }}>
                {fmtBR(item.nota)}
              </Text>
            </G>
          );
        })}
        <Line x1={w - 100} y1={h + 4} x2={w - 86} y2={h + 4} stroke={PRIMARY} strokeWidth={1} strokeDasharray="3,2" />
        <Text x={w - 82} y={h + 7} fill={TEXT_LIGHT} style={{ fontSize: 6 }}>Nível Estruturado ({fmtBR(threshold, 1)})</Text>
        <Line x1={w - 100} y1={h + 14} x2={w - 86} y2={h + 14} stroke={ACCENT} strokeWidth={1.5} />
        <Text x={w - 82} y={h + 17} fill={TEXT_LIGHT} style={{ fontSize: 6 }}>Maturidade Atual</Text>
      </Svg>
    </View>
  );
}

// ── Ranking Bar Chart ────────────────────────────────────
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

// ── Grouped Bar Chart (Análise de GAP) — scaled up to fill mini-quiz page ──
function GroupedBarChart({ data }: { data: Array<{ area: string; maturidade: number; gap: number }> }) {
  const w = 720;
  const h = 210;
  const ml = 60;
  const mt = 24;
  const mb = 34;
  const mr = 30;
  const chartW = w - ml - mr;
  const chartH = h - mt - mb;
  const maxVal = 4.5;
  const groupW = chartW / data.length;
  const barW = groupW * 0.3;
  const barGap = groupW * 0.08;

  return (
    <View style={{ alignItems: "center", marginBottom: 10 }}>
      <Text style={{ fontSize: 12, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK, textAlign: "center", marginBottom: 6 }}>
        Maturidade Atual vs. GAP de Melhoria por Área
      </Text>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        {/* Y axis grid */}
        {[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].map((v) => {
          const y = mt + chartH - (v / maxVal) * chartH;
          return (
            <G key={`y${v}`}>
              <Line x1={ml} y1={y} x2={w - mr} y2={y} stroke="#e8e8e8" strokeWidth={0.6} />
              <Text x={ml - 8} y={y + 4} textAnchor="end" fill={TEXT_LIGHT} style={{ fontSize: 9 }}>{v.toFixed(1)}</Text>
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
              <Rect x={gx} y={baseline - mH} width={barW} height={mH} fill={ACCENT} />
              <Text x={gx + barW / 2} y={baseline - mH - 6} textAnchor="middle" fill={ACCENT} style={{ fontSize: 10, fontFamily: "Sora", fontWeight: 700 }}>
                {fmtBR(item.maturidade)}
              </Text>
              <Rect x={gx + barW + barGap} y={baseline - gH} width={barW} height={gH} fill={GREY} />
              <Text x={gx + barW + barGap + barW / 2} y={baseline - gH - 6} textAnchor="middle" fill={GREY} style={{ fontSize: 10, fontFamily: "Sora", fontWeight: 700 }}>
                {fmtBR(item.gap)}
              </Text>
              <Text x={gx + barW + barGap / 2} y={baseline + 18} textAnchor="middle" fill={TEXT_DARK} style={{ fontSize: 10 }}>
                {item.area}
              </Text>
            </G>
          );
        })}
        {/* Legend */}
        <Rect x={w - 180} y={6} width={14} height={11} fill={ACCENT} />
        <Text x={w - 162} y={15} fill={TEXT_DARK} style={{ fontSize: 9 }}>Maturidade Atual</Text>
        <Rect x={w - 180} y={22} width={14} height={11} fill={GREY} />
        <Text x={w - 162} y={31} fill={TEXT_DARK} style={{ fontSize: 9 }}>GAP de Melhoria</Text>
      </Svg>
    </View>
  );
}

// ── Blurred page images (imported via Vite, same pattern as logos) ──
function resolveAsset(url: URL): string {
  return url.protocol === "file:" ? url.pathname : url.href;
}
const BLUR_IMAGES: Record<string, string> = {
  priorizacao: resolveAsset(new URL("../../assets/mini-quiz-blurred/priorizacao.jpg", import.meta.url)),
  ranking: resolveAsset(new URL("../../assets/mini-quiz-blurred/ranking.jpg", import.meta.url)),
  criticos: resolveAsset(new URL("../../assets/mini-quiz-blurred/criticos.jpg", import.meta.url)),
  contradicoes: resolveAsset(new URL("../../assets/mini-quiz-blurred/contradicoes.jpg", import.meta.url)),
  diagnostico: resolveAsset(new URL("../../assets/mini-quiz-blurred/diagnostico.jpg", import.meta.url)),
  objetivos: resolveAsset(new URL("../../assets/mini-quiz-blurred/objetivos.jpg", import.meta.url)),
  cronograma: resolveAsset(new URL("../../assets/mini-quiz-blurred/cronograma.jpg", import.meta.url)),
  conclusao: resolveAsset(new URL("../../assets/mini-quiz-blurred/conclusao.jpg", import.meta.url)),
};

// ── Locked Page with real Gaussian blur background ──
function BlurredPage({ variant, sidebarTitle, contentTitle }: { variant: string; sidebarTitle: string; contentTitle?: string }) {
  const imgSrc = BLUR_IMAGES[variant];
  return (
    <Page size={PAGE_16_9} style={s.page} wrap={false}>
      <SlideSidebar title={sidebarTitle} />
      <View style={{ flex: 1, position: "relative", backgroundColor: LIGHT_BG }}>
        {/* Blurred content background — pushed below title area */}
        {imgSrc && <Image src={imgSrc} style={{ position: "absolute", top: 70, left: 0, width: 780, height: PAGE_16_9[1] - 70 }} />}

        {/* Clean title bar covering the top of the blur */}
        <View style={{ backgroundColor: LIGHT_BG, paddingTop: 28, paddingLeft: 28, paddingRight: 28, paddingBottom: 14 }}>
          {contentTitle && (
            <Text style={s.pageTitle}>{contentTitle}</Text>
          )}
        </View>

        {/* CTA card */}
        <View style={{
          position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
          justifyContent: "center", alignItems: "center", padding: 40,
        }}>
          <View style={{
            backgroundColor: "rgba(255,255,255,0.92)",
            borderLeft: `4 solid ${ACCENT}`,
            padding: 24, maxWidth: 420, borderRadius: 4,
            borderTop: "1 solid rgba(0,0,0,0.06)",
            borderRight: "1 solid rgba(0,0,0,0.06)",
            borderBottom: "1 solid rgba(0,0,0,0.1)",
          }}>
            <Text style={{ fontSize: 16, fontFamily: "Sora", fontWeight: 700, color: ACCENT, marginBottom: 8 }}>
              Conteúdo Exclusivo
            </Text>
            <Text style={{ fontSize: 10, color: TEXT_MED, lineHeight: 1.5, marginBottom: 12 }}>
              Esta seção está disponível no Insight 360° Vanguard completo, com análise aprofundada baseada em +240 pontos de diagnóstico e validação por evidência.
            </Text>
            <View style={{ backgroundColor: PRIMARY, padding: 10, alignItems: "center", borderRadius: 4 }}>
              <Text style={{ fontSize: 10, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>
                Solicite o diagnóstico completo
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Page>
  );
}

// ══════════════════════════════════════════════════════════
// MAIN DOCUMENT
// ══════════════════════════════════════════════════════════

export interface GapInsights {
  titulo: string;
  tabela: Array<{
    area: string;
    maturidade: number;
    gap: number;
    observacao: string;
  }>;
}

interface MiniQuizPdfDocProps {
  analise: AnaliseVanguard;
  lead: LeadData;
  gapInsights?: GapInsights;
}

export function MiniQuizPdfDoc({ analise, lead, gapInsights }: MiniQuizPdfDocProps) {
  const year = new Date().getFullYear();
  const dateStr = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
  const mediaGeral = analise.maturidades.length > 0
    ? analise.maturidades.reduce((a, b) => a + b.mediaLikert, 0) / analise.maturidades.length
    : 0;
  const estagioInfo = ESTAGIO_STATUS[analise.estagioGeral] || ESTAGIO_STATUS.intuicao;
  const radarData = analise.maturidades.map((m) => ({ area: m.pilarNome, nota: m.mediaLikert }));
  const gargalo = analise.gargaloPrincipal;

  return (
    <Document>
      {/* ═══ PAGE 1: CAPA ═══ */}
      <Page size={PAGE_16_9} style={{ flexDirection: "row", fontFamily: "Sora", minHeight: PAGE_16_9[1] }} wrap={false}>
        <View style={{ width: "35%", backgroundColor: PRIMARY, padding: 30, paddingTop: 40, justifyContent: "flex-start" }}>
          <Text style={{ fontFamily: "Sora", fontWeight: 700, color: WHITE, fontSize: 18, lineHeight: 1.4 }}>
            Mapa de{"\n"}Aceleração{"\n"}de Receita{"\n"}{year}
          </Text>
          <Image src={brlLogo} style={{ position: "absolute", bottom: 18, left: 18, width: 100 }} />
        </View>
        <View style={{ width: "65%", backgroundColor: LIGHT_BG, padding: 50, justifyContent: "center" }}>
          <Image src={brlLabsLogo} style={{ width: 200, marginBottom: 24 }} />
          <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 40, color: PRIMARY, lineHeight: 1.15, marginBottom: 14 }}>
            {lead.empresa || "Sua Empresa"}
          </Text>
          <View style={{ borderLeft: `3 solid ${GREY}`, paddingLeft: 14, marginBottom: 30 }}>
            <Text style={{ fontFamily: "Sora", fontWeight: 400, fontSize: 14, color: TEXT_MED, lineHeight: 1.4 }}>
              Mapa de Aceleração de Receita{"\n"}Maturidade Empresarial
            </Text>
          </View>
          <View style={{ marginTop: 20 }}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
              <View style={{ width: 6, height: 6, backgroundColor: GREY, marginRight: 8 }} />
              <Text style={{ fontSize: 10, color: TEXT_MED }}>{lead.nome}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ width: 6, height: 6, backgroundColor: GREY, marginRight: 8 }} />
              <Text style={{ fontSize: 10, color: TEXT_MED }}>{dateStr}</Text>
            </View>
          </View>
        </View>
      </Page>

      {/* ═══ PAGE 2: PRIORIZAÇÃO MATEMÁTICA (LOCKED) ═══ */}
      <BlurredPage variant="priorizacao" sidebarTitle={"Priorização\nMatemática"} contentTitle="Onde Investir Primeiro? A Matemática Responde" />

      {/* ═══ PAGE 3: PERFIL DA EMPRESA (OPEN) ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Perfil da\nEmpresa"} />
        <View style={s.content}>
          <Text style={{ ...s.pageTitle, marginBottom: 16 }}>Quem é a {lead.empresa || "Sua Empresa"}?</Text>

          <View style={{ flexDirection: "row", marginBottom: 16, marginTop: 6 }}>
            <View style={{ flex: 1, marginRight: 20 }}>
              <View style={{ ...s.fieldGroup, marginBottom: 14, paddingVertical: 5 }}>
                <Text style={s.fieldLabel}>Responsável</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12 }}>{lead.nome}</Text>
              </View>
              <View style={{ ...s.fieldGroup, marginBottom: 14, paddingVertical: 5 }}>
                <Text style={s.fieldLabel}>Segmento</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12 }}>{lead.segmento || "Não informado"}</Text>
              </View>
              <View style={{ ...s.fieldGroup, marginBottom: 14, paddingVertical: 5 }}>
                <Text style={s.fieldLabel}>Funcionários</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12 }}>{lead.numeroFuncionarios || "Não informado"}</Text>
              </View>
              {lead.cnpj && (
                <View style={{ ...s.fieldGroup, paddingVertical: 5 }}>
                  <Text style={s.fieldLabel}>CNPJ</Text>
                  <Text style={{ ...s.fieldValue, fontSize: 12 }}>{lead.cnpj}</Text>
                </View>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ ...s.fieldGroup, marginBottom: 14, paddingVertical: 5 }}>
                <Text style={s.fieldLabel}>Faturamento Médio</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12, fontFamily: "Sora", fontWeight: 700 }}>{lead.faturamento || "Não informado"}</Text>
              </View>
              {lead.ticketMedio && (
                <View style={{ ...s.fieldGroup, marginBottom: 14, paddingVertical: 5 }}>
                  <Text style={s.fieldLabel}>Ticket Médio</Text>
                  <Text style={{ ...s.fieldValue, fontSize: 12, fontFamily: "Sora", fontWeight: 700 }}>{lead.ticketMedio}</Text>
                </View>
              )}
              <View style={{ ...s.fieldGroup, marginBottom: 14, paddingVertical: 5 }}>
                <Text style={s.fieldLabel}>Estágio de Maturidade</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12, fontFamily: "Sora", fontWeight: 700, color: PRIMARY }}>
                  {estagioInfo.label}
                </Text>
              </View>
              <View style={{ ...s.fieldGroup, paddingVertical: 5 }}>
                <Text style={s.fieldLabel}>Score Geral</Text>
                <Text style={{ ...s.fieldValue, fontSize: 12, fontFamily: "Sora", fontWeight: 700, color: PRIMARY }}>
                  {analise.scoreGeralBruto}%
                </Text>
              </View>
            </View>
          </View>

          {/* Quote / context box */}
          <View style={{ backgroundColor: ACCENT_TINT, borderLeft: `3 solid ${ACCENT}`, padding: 14, marginTop: 8 }}>
            <Text style={{ fontSize: 10, color: TEXT_MED, lineHeight: 1.5, textAlign: "justify" }}>
              Este mapa de aceleração avaliou 5 pilares fundamentais da gestão empresarial através de 50 perguntas estratégicas. O resultado apresenta uma visão geral da maturidade da sua empresa e identifica os principais gargalos que podem estar limitando seu crescimento.
            </Text>
          </View>

          {/* Gargalo highlight */}
          <View style={{ backgroundColor: PRIMARY, padding: 14, marginTop: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 10, fontFamily: "Sora", fontWeight: 700, color: WHITE, textTransform: "uppercase", letterSpacing: 1 }}>
              Principal Gargalo
            </Text>
            <Text style={{ fontSize: 20, fontFamily: "Sora", fontWeight: 700, color: WHITE }}>
              {gargalo.pilarNome}
            </Text>
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 4: RANKING DE URGÊNCIA (LOCKED) ═══ */}
      <BlurredPage variant="ranking" sidebarTitle={"Ranking de\nUrgência"} contentTitle="Ranking de Urgência de Intervenção" />

      {/* ═══ PAGE 5: RESUMO EXECUTIVO (OPEN) ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Resumo\nExecutivo"} />
        <View style={{ ...s.content, justifyContent: "space-between" }}>
          <View>
            <Text style={{ ...s.pageTitle, fontSize: 24, marginBottom: 18 }}>Panorama da Maturidade Empresarial</Text>
            <Text style={{ ...s.bodyText, fontSize: 12, lineHeight: 1.7, marginBottom: 28 }}>
              Sua empresa encontra-se no estágio de {ESTAGIO_LABELS[analise.estagioGeral]}, com uma nota média geral de {fmtBR(mediaGeral)} em uma escala de 1 a 5. A análise considerou os pilares de Gestão de Pessoas, Financeiro, Vendas, Processos e Marketing.
            </Text>

            {/* Key findings as numbered points */}
            <View style={{ flexDirection: "row", marginBottom: 28 }}>
              <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 34, color: GREY, width: 40, textAlign: "center" }}>1</Text>
              <Text style={{ flex: 1, fontSize: 12, color: TEXT_MED, lineHeight: 1.7, paddingTop: 8, textAlign: "justify" }}>
                O pilar com maior necessidade de atenção é {gargalo.pilarNome}, com índice de prioridade de {fmtBR(gargalo.indicePrioridade)} — representando o maior impacto negativo no desempenho geral do negócio.
              </Text>
            </View>

            {(() => {
              const melhor = analise.maturidades.reduce((a, b) => a.mediaLikert > b.mediaLikert ? a : b);
              return (
                <View style={{ flexDirection: "row", marginBottom: 28 }}>
                  <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 34, color: GREY, width: 40, textAlign: "center" }}>2</Text>
                  <Text style={{ flex: 1, fontSize: 12, color: TEXT_MED, lineHeight: 1.7, paddingTop: 8, textAlign: "justify" }}>
                    O pilar mais desenvolvido é {melhor.pilarNome}, com nota {fmtBR(melhor.mediaLikert)} ({ESTAGIO_LABELS[melhor.estagio]}). Este é um ponto forte que pode ser alavancado para impulsionar melhorias em outras áreas.
                  </Text>
                </View>
              );
            })()}

            {(() => {
              const emSobrev = analise.maturidades.filter(m => m.estagio === "sobrevivencia" || m.estagio === "intuicao");
              return (
                <View style={{ flexDirection: "row", marginBottom: 28 }}>
                  <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 34, color: GREY, width: 40, textAlign: "center" }}>3</Text>
                  <Text style={{ flex: 1, fontSize: 12, color: TEXT_MED, lineHeight: 1.7, paddingTop: 8, textAlign: "justify" }}>
                    {emSobrev.length > 0
                      ? `${emSobrev.length} de 5 pilares estão abaixo do nível de Estruturação (nota 3,0), indicando oportunidades significativas de melhoria que podem gerar retorno rápido.`
                      : "Todos os pilares estão acima do nível de Estruturação, indicando uma base sólida para escalar o negócio com foco em otimização."}
                  </Text>
                </View>
              );
            })()}
          </View>

          {/* Score bar at bottom */}
          <View style={{ borderLeft: `4 solid ${ACCENT}`, backgroundColor: ACCENT_TINT, padding: 18, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "baseline" }}>
              <Text style={{ fontSize: 14, fontFamily: "Sora", fontWeight: 700, color: PRIMARY, textTransform: "uppercase", letterSpacing: 1 }}>
                Nota Média Geral
              </Text>
              <Text style={{ fontSize: 10, color: TEXT_LIGHT, marginLeft: 10 }}>(Escala 0 a 5)</Text>
            </View>
            <Text style={{ fontSize: 38, fontFamily: "Sora", fontWeight: 700, color: ACCENT }}>
              {fmtBR(mediaGeral)}
            </Text>
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 6: PONTOS CRÍTICOS (LOCKED) ═══ */}
      <BlurredPage variant="criticos" sidebarTitle={"Pontos\nCríticos"} contentTitle="Pontos Críticos que Limitam o Crescimento" />

      {/* ═══ PAGE 7: VISÃO 360° (OPEN) ═══ */}
      <Page size={PAGE_16_9} style={s.page} wrap={false}>
        <SlideSidebar title={"Visão\n360°"} />
        <View style={s.content}>
          <Text style={s.pageTitle}>Visão Integrada da Maturidade</Text>
          <View style={{ flexDirection: "row" }}>
            <View style={{ flex: 1, marginRight: 14 }}>
              <View style={{ borderLeft: `3 solid ${GREY}`, backgroundColor: WHITE, padding: 10, marginBottom: 8 }}>
                <Text style={{ ...s.sectionLabel, color: GREY, fontSize: 8 }}>Diagnóstico Geral</Text>
                <Text style={{ fontSize: 8, color: TEXT_MED, lineHeight: 1.4, textAlign: "justify" }}>
                  A empresa apresenta perfil de maturidade no estágio {ESTAGIO_LABELS[analise.estagioGeral]}, com variações significativas entre os pilares. O pilar de {gargalo.pilarNome} demanda atenção prioritária para destravar o crescimento.
                </Text>
              </View>
              <View style={{ borderLeft: `3 solid ${GREY}`, backgroundColor: WHITE, padding: 10, marginBottom: 8 }}>
                <Text style={{ ...s.sectionLabel, color: GREY, fontSize: 8 }}>Maior GAP</Text>
                <Text style={{ fontSize: 11, fontFamily: "Sora", fontWeight: 700, color: TEXT_DARK }}>
                  {gargalo.pilarNome} ({fmtBR(analise.maturidades.find(m => m.pilarId === gargalo.pilarId)?.mediaLikert || 0)})
                </Text>
                <Text style={{ fontSize: 8, color: TEXT_MED, marginTop: 2, lineHeight: 1.4 }}>
                  Pilar com maior impacto negativo no desempenho geral. Priorizar melhorias aqui trará o maior retorno sobre o investimento.
                </Text>
              </View>
              <View style={{ borderTop: `0.5 solid ${BORDER}`, paddingTop: 8, flexDirection: "row", marginTop: 4 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 8, color: TEXT_LIGHT, textTransform: "uppercase", letterSpacing: 0.5 }}>Média Geral</Text>
                  <Text style={{ fontSize: 22, fontFamily: "Sora", fontWeight: 700, color: ACCENT }}>{fmtBR(mediaGeral)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 8, color: TEXT_LIGHT, textTransform: "uppercase", letterSpacing: 0.5 }}>Meta Mínima</Text>
                  <Text style={{ fontSize: 22, fontFamily: "Sora", fontWeight: 700, color: ACCENT }}>3,00</Text>
                </View>
              </View>
            </View>
            <View style={{ width: 300 }}>
              <RadarChart radar={radarData} threshold={3.0} />
            </View>
          </View>
          <PageLogo />
        </View>
      </Page>

      {/* ═══ PAGE 8: CONTRADIÇÕES ESTRUTURAIS (LOCKED) ═══ */}
      <BlurredPage variant="contradicoes" sidebarTitle={"Contradições\nEstruturais"} contentTitle="Contradições que Travam o Crescimento" />

      {/* ═══ PAGES 9-12: REMAINING LOCKED ═══ */}
      <BlurredPage variant="diagnostico" sidebarTitle={"Diagnóstico\nCompleto"} contentTitle="Diagnóstico Completo: Risco → Causa → Solução" />
      <BlurredPage variant="objetivos" sidebarTitle={`Objetivos\n${year}`} contentTitle={`Objetivos Estratégicos ${year}`} />
      <BlurredPage variant="cronograma" sidebarTitle={"Cronograma\nde\nImplementação"} contentTitle="Plano de Ação em Ondas Sequenciais" />
      <BlurredPage variant="conclusao" sidebarTitle={"Conclusão e\nDiretrizes"} contentTitle="Diretrizes Estratégicas para o Próximo Ciclo" />

      {/* ═══ PAGE 13: ANÁLISE DE GAP — matches DevolutivaPdf layout exactly ═══ */}
      {(() => {
        const tabela = gapInsights?.tabela || analise.maturidades.map((m) => ({
          area: m.pilarNome,
          maturidade: m.mediaLikert,
          gap: 5 - m.mediaLikert,
          observacao: "",
        }));
        return (
          <Page size={PAGE_16_9} style={s.page} wrap={false}>
            <SlideSidebar title={"Análise\nde GAP"} />
            <View style={s.content}>
              <Text style={{ ...s.pageTitle, fontSize: 22, marginBottom: 12 }}>
                {gapInsights?.titulo || "Análise de GAP por Pilar"}
              </Text>

              <GroupedBarChart data={tabela.map((l) => ({ area: l.area, maturidade: l.maturidade, gap: l.gap }))} />

              {/* Table below chart */}
              <View style={{ ...s.tableHeader, marginTop: 8, paddingBottom: 6 }}>
                <Text style={{ ...s.tableHeaderText, flex: 1.3, fontSize: 11 }}>Área</Text>
                <Text style={{ ...s.tableHeaderText, flex: 0.7, fontSize: 11, textAlign: "center" }}>Matur.</Text>
                <Text style={{ ...s.tableHeaderText, flex: 0.7, fontSize: 11, textAlign: "center" }}>GAP</Text>
                <Text style={{ ...s.tableHeaderText, flex: 4, fontSize: 11 }}>Observação</Text>
              </View>
              {tabela.map((linha, i) => (
                <View key={i} style={{ ...s.tableRow, paddingVertical: 7 }}>
                  <Text style={{ ...s.tableCell, flex: 1.3, fontSize: 10, fontFamily: "Sora", fontWeight: 700, color: PRIMARY }}>{linha.area}</Text>
                  <Text style={{ ...s.tableCell, flex: 0.7, fontSize: 10, textAlign: "center" }}>{fmtBR(linha.maturidade)}</Text>
                  <Text style={{ ...s.tableCell, flex: 0.7, fontSize: 10, textAlign: "center", fontFamily: "Sora", fontWeight: 700 }}>{fmtBR(linha.gap)}</Text>
                  <View style={{ flex: 4 }}><Text style={{ ...s.tableCell, fontSize: 9, color: TEXT_MED, lineHeight: 1.45 }}>{linha.observacao}</Text></View>
                </View>
              ))}
              <PageLogo />
            </View>
          </Page>
        );
      })()}
    </Document>
  );
}

export async function downloadMiniQuizPdf(
  analise: AnaliseVanguard,
  lead: LeadData,
  gapInsights?: GapInsights
) {
  const blob = await pdf(
    <MiniQuizPdfDoc analise={analise} lead={lead} gapInsights={gapInsights} />
  ).toBlob();

  const slug = (lead.empresa || lead.nome || "diagnostico")
    .replace(/\s+/g, "-")
    .toLowerCase();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mapa-aceleracao-receita-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
