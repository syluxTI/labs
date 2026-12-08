import { Buffer } from 'buffer';
if (!globalThis.Buffer) globalThis.Buffer = Buffer;

import { Document, Font, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { PlanejamentoOutput, PlanejamentoSemana } from '@/integrations/supabase/maestro-types';

// ── Asset resolution (browser via /assets URL, Node via filesystem) ────────
const isBrowser = typeof window !== 'undefined';
const fontPath = (file: string): string => {
  if (isBrowser) return `/fonts/${file}`;
  // In Node CLI runs, resolve absolute path against project root.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cwd = (globalThis as any)?.process?.cwd?.() ?? '.';
  return `${cwd}/public/fonts/${file}`;
};
const publicAsset = (file: string): string => {
  if (isBrowser) return `/${file}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cwd = (globalThis as any)?.process?.cwd?.() ?? '.';
  return `${cwd}/public/${file}`;
};
const MAESTRO_LOGO_SRC = publicAsset('maestro-product-logo.png');
Font.register({
  family: 'Sora',
  fonts: [
    { src: fontPath('Sora-Regular.ttf'), fontWeight: 400 },
    { src: fontPath('Sora-SemiBold.ttf'), fontWeight: 600 },
    { src: fontPath('Sora-Bold.ttf'), fontWeight: 700 },
  ],
});
Font.registerHyphenationCallback((word: string) => [word]);

// ── Maestro tokens (matches src/index.css .maestro-theme.dark) ─────────────
// Dark UI palette mirrors how Maestro renders in-app: black background,
// light text, single red accent.
const C = {
  red: '#E63534',          // Trustfire Red — single accent
  page: '#121212',          // page background (foreground 0 0% 7%)
  card: '#1C1C1C',          // elevated surfaces (cards, table head, pills)
  cardSoft: '#181818',      // very-soft elevated (highlight cards)
  ink: '#FAFAFA',           // primary text (foreground 0 0% 98%)
  mid: '#A0A0A0',           // muted grey text (muted-foreground 0 0% 60%)
  dim: '#5A5A5A',           // dim grey for low-emphasis indicators
  line: '#2E2E2E',          // dark borders / dividers
  white: '#FFFFFF',
};

const A4: [number, number] = [595.28, 841.89];

// ── Styles ─────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  page: {
    fontFamily: 'Sora',
    paddingTop: 38,
    paddingBottom: 44,
    paddingHorizontal: 42,
    fontSize: 10,
    color: C.ink,
    backgroundColor: C.page,
    lineHeight: 1.45,
  },
  // Cover
  cover: {
    fontFamily: 'Sora',
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 0,
    color: C.ink,
    backgroundColor: C.page,
  },
  coverBand: {
    backgroundColor: C.red,
    paddingTop: 56,
    paddingBottom: 70,
    paddingHorizontal: 48,
  },
  coverEyebrow: {
    color: C.white,
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginBottom: 12,
    opacity: 0.9,
  },
  coverTitle: {
    color: C.white,
    fontSize: 32,
    fontWeight: 700,
    lineHeight: 1.1,
    marginBottom: 10,
  },
  coverSub: {
    color: C.white,
    fontSize: 13,
    fontWeight: 400,
    opacity: 0.92,
  },
  coverBody: {
    paddingTop: 36,
    paddingHorizontal: 48,
    paddingBottom: 48,
  },
  coverSectionLabel: {
    color: C.red,
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  coverSummaryRow: { flexDirection: 'row', marginTop: 24 },
  coverSummaryCell: {
    flex: 1,
    borderTopWidth: 2,
    borderTopColor: C.red,
    paddingTop: 8,
    marginRight: 12,
  },
  coverSummaryLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: C.mid,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  coverSummaryValue: { fontSize: 18, fontWeight: 700, color: C.ink },

  // Cover — Sumário (Table of Contents)
  tocBlock: { marginTop: 26 },
  tocRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    paddingVertical: 5,
    borderBottomWidth: 0.4,
    borderBottomColor: C.line,
  },
  tocNumber: {
    fontSize: 9,
    fontWeight: 700,
    color: C.red,
    letterSpacing: 1,
    width: 26,
  },
  tocTitle: { flex: 1, fontSize: 10, color: C.ink, fontWeight: 600 },
  tocSubtitle: { fontSize: 8.5, color: C.mid, marginRight: 10 },
  tocPage: {
    fontSize: 9,
    fontWeight: 700,
    color: C.ink,
    width: 22,
    textAlign: 'right',
  },

  // Inner pages
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 0.6,
    borderBottomColor: C.line,
    paddingBottom: 8,
    marginBottom: 16,
  },
  pageHeaderTag: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 2.4,
    textTransform: 'uppercase',
    color: C.red,
    flex: 1,
  },
  pageHeaderEmpresa: { fontSize: 8, color: C.mid, fontWeight: 600 },
  pageTitle: {
    fontSize: 22,
    fontWeight: 700,
    color: C.ink,
    marginBottom: 10,
  },
  pageSubtitle: { fontSize: 10.5, color: C.mid, marginBottom: 14, lineHeight: 1.5 },

  sectionDivider: {
    height: 2,
    backgroundColor: C.red,
    width: 36,
    marginTop: 4,
    marginBottom: 18,
  },

  // Generic blocks
  paragraph: { fontSize: 10, color: C.ink, marginBottom: 8, lineHeight: 1.55 },
  bullet: { flexDirection: 'row', marginBottom: 4 },
  bulletDot: { width: 6, fontSize: 10, color: C.red, fontWeight: 700 },
  bulletText: { flex: 1, fontSize: 10, color: C.ink, lineHeight: 1.5 },

  // Highlight box (e.g. grande aposta)
  highlight: {
    borderLeftWidth: 3,
    borderLeftColor: C.red,
    backgroundColor: C.cardSoft,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  highlightLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  highlightText: { fontSize: 11, fontWeight: 600, color: C.ink, lineHeight: 1.4 },

  // 2-column grid
  twoCol: { flexDirection: 'row', marginBottom: 12 },
  col: { flex: 1, marginRight: 12 },
  colLast: { marginRight: 0 },
  fieldLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: C.mid,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  fieldValue: { fontSize: 10, color: C.ink, lineHeight: 1.5 },

  // Pills
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  pill: {
    backgroundColor: C.card,
    color: C.ink,
    fontSize: 9,
    fontWeight: 600,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 5,
    marginBottom: 5,
    borderRadius: 10,
  },
  pillRed: { backgroundColor: C.red, color: C.white },

  // Priority cards
  prioCard: {
    flexDirection: 'row',
    backgroundColor: C.card,
    borderLeftWidth: 4,
    borderLeftColor: C.red,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  prioNumber: {
    width: 26,
    height: 26,
    backgroundColor: C.red,
    color: C.white,
    fontSize: 12,
    fontWeight: 700,
    textAlign: 'center',
    paddingTop: 4,
    borderRadius: 13,
    marginRight: 12,
  },
  prioBody: { flex: 1 },
  prioTagRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  prioTag: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: C.red,
    marginRight: 8,
  },
  prioTitle: { fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 4 },
  prioPorque: { fontSize: 9, color: C.mid, lineHeight: 1.5, marginBottom: 6 },
  prioFooterRow: { flexDirection: 'row' },
  prioFooterLabel: { fontSize: 8, fontWeight: 700, color: C.red, letterSpacing: 0.8, marginRight: 4 },
  prioFooterText: { fontSize: 9, color: C.ink, flex: 1 },

  // Bar chart (weekly hours)
  chartFrame: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 64,
    borderBottomWidth: 0.6,
    borderBottomColor: C.line,
    marginBottom: 4,
  },
  chartBarSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', marginHorizontal: 6 },
  chartBar: { width: '100%', backgroundColor: C.red },
  chartLabelRow: { flexDirection: 'row', marginBottom: 14 },
  chartLabelSlot: { flex: 1, alignItems: 'center', marginHorizontal: 6 },
  chartLabelTop: { fontSize: 9, fontWeight: 700, color: C.ink },
  chartLabelBot: { fontSize: 8, color: C.mid, marginTop: 2 },

  // Week panels
  weekCard: {
    borderWidth: 0.6,
    borderColor: C.line,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  weekHead: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 6 },
  weekNumber: {
    fontSize: 18,
    fontWeight: 700,
    color: C.red,
    marginRight: 10,
  },
  weekTema: { fontSize: 12, fontWeight: 700, color: C.ink, marginRight: 8 },
  weekDias: { fontSize: 8, color: C.mid, fontWeight: 600 },
  weekFrase: { fontSize: 9, color: C.mid, marginBottom: 8 },

  entrega: { flexDirection: 'row', marginBottom: 4, alignItems: 'flex-start' },
  entregaDot: { width: 8, fontSize: 9, color: C.red, fontWeight: 700, marginTop: 1 },
  entregaTitle: { flex: 1, fontSize: 9, fontWeight: 600, color: C.ink, lineHeight: 1.4 },
  entregaMeta: { fontSize: 8, color: C.mid, marginLeft: 6 },

  weekKpiRow: {
    flexDirection: 'row',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 0.6,
    borderTopColor: C.line,
  },
  weekKpiLabel: { fontSize: 8, fontWeight: 700, color: C.red, letterSpacing: 1, marginRight: 6 },
  weekKpiText: { fontSize: 9, color: C.ink, flex: 1 },

  // Tables
  tableRow: { flexDirection: 'row', borderBottomWidth: 0.4, borderBottomColor: C.line, paddingVertical: 6 },
  tableHead: {
    backgroundColor: C.card,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  tableHeadCell: {
    fontSize: 8,
    fontWeight: 700,
    color: C.mid,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  tableCell: { fontSize: 9, color: C.ink, paddingHorizontal: 4 },

  // Risk row
  riskRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  riskBar: { width: 4, alignSelf: 'stretch', marginRight: 8 },
  riskBody: { flex: 1 },
  riskTitle: { fontSize: 10, fontWeight: 700, color: C.ink, marginBottom: 2 },
  riskMeta: { fontSize: 8, color: C.mid, lineHeight: 1.4 },

  // Footer
  footer: {
    position: 'absolute',
    bottom: 28,
    left: 48,
    right: 48,
    flexDirection: 'row',
    borderTopWidth: 0.6,
    borderTopColor: C.line,
    paddingTop: 6,
  },
  footerL: { flex: 1, fontSize: 8, color: C.mid },
  footerR: { fontSize: 8, color: C.mid, fontWeight: 600 },
});

// ── Helpers ────────────────────────────────────────────────────────────────
function brl(n: number): string {
  if (!Number.isFinite(n)) return 'R$ 0';
  return `R$ ${n.toLocaleString('pt-BR')}`;
}

// Strip internal bloco-key references (e.g. "[mkt-bloco-5]", "[bloco-3-missao]")
// from any text we render. The AI sometimes injects them; readers shouldn't see them.
function cleanRefs(input: string | undefined | null): string {
  if (!input) return '';
  return input.replace(/\s*\[[a-z0-9-]+\]\s*/gi, ' ').replace(/\s{2,}/g, ' ').trim();
}

function PageHeader({ tag, empresa }: { tag: string; empresa: string }) {
  return (
    <View style={s.pageHeader} fixed>
      <Text style={s.pageHeaderTag}>{tag}</Text>
      <Text style={s.pageHeaderEmpresa}>{empresa.toUpperCase()}</Text>
    </View>
  );
}

function PageFooter({ empresa }: { empresa: string }) {
  return (
    <>
      <View style={s.footer} fixed>
        <Text style={s.footerL}>Planejamento de Branding e Marketing · {empresa}</Text>
        <Text
          style={s.footerR}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
        />
      </View>
      <Image
        src={MAESTRO_LOGO_SRC}
        fixed
        style={{ position: 'absolute', bottom: 14, right: 42, width: 56, opacity: 0.85 }}
      />
    </>
  );
}

function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <>
      <Text style={s.pageTitle}>{title}</Text>
      {subtitle ? <Text style={s.pageSubtitle}>{subtitle}</Text> : null}
      <View style={s.sectionDivider} />
    </>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────
export function PlanejamentoPdf({ data }: { data: PlanejamentoOutput }) {
  const empresa = data.empresa?.nome || 'Empresa';
  const empresario = data.empresa?.empresario || '';
  const segmento = data.empresa?.segmento || '';
  const marca = data.marca_uma_pagina ?? ({} as PlanejamentoOutput['marca_uma_pagina']);
  const semanas = (data.semanas ?? []) as PlanejamentoSemana[];
  const maxHoras = Math.max(
    1,
    ...semanas.map((w) => (w.entregaveis ?? []).reduce((a, e) => a + (e.horas ?? 0), 0)),
  );

  return (
    <Document title={`Planejamento 30 dias — ${empresa}`}>
      {/* ───────── Cover ───────── */}
      <Page size={A4} style={s.cover}>
        <View style={s.coverBand}>
          <Image
            src={MAESTRO_LOGO_SRC}
            style={{ position: 'absolute', top: 28, right: 36, width: 70, opacity: 0.95 }}
          />
          <Text style={s.coverEyebrow}>Planejamento · 30 dias</Text>
          <Text style={s.coverTitle}>Planejamento de Branding e Marketing</Text>
          <Text style={s.coverSub}>
            {empresa}
            {empresario ? ` · ${empresario}` : ''}
            {segmento ? ` · ${segmento}` : ''}
          </Text>
        </View>
        <View style={s.coverBody}>
          <Text style={s.coverSectionLabel}>Escopo</Text>
          <Text style={s.paragraph}>
            Plano enxuto de 30 dias focado em <Text style={{ fontWeight: 700, color: C.red }}>Branding</Text> e{' '}
            <Text style={{ fontWeight: 700, color: C.red }}>Marketing</Text>. Cada entregável conecta um ativo
            já construído nos manuais com uma ação concreta no mercado.
          </Text>

          {data.diagnostico?.grande_aposta ? (
            <View style={[s.highlight, { marginTop: 24 }]}>
              <Text style={s.highlightLabel}>A grande aposta dos 30 dias</Text>
              <Text style={s.highlightText}>{cleanRefs(data.diagnostico.grande_aposta)}</Text>
            </View>
          ) : null}

          <View style={s.coverSummaryRow}>
            <View style={s.coverSummaryCell}>
              <Text style={s.coverSummaryLabel}>Prioridades</Text>
              <Text style={s.coverSummaryValue}>{data.prioridades?.length ?? 0}</Text>
            </View>
            <View style={s.coverSummaryCell}>
              <Text style={s.coverSummaryLabel}>Entregáveis</Text>
              <Text style={s.coverSummaryValue}>
                {semanas.reduce((n, w) => n + (w.entregaveis?.length ?? 0), 0)}
              </Text>
            </View>
            <View style={s.coverSummaryCell}>
              <Text style={s.coverSummaryLabel}>Horas totais</Text>
              <Text style={s.coverSummaryValue}>{data.total_horas ?? 0}h</Text>
            </View>
            <View style={[s.coverSummaryCell, { marginRight: 0 }]}>
              <Text style={s.coverSummaryLabel}>Custo estimado</Text>
              <Text style={s.coverSummaryValue}>{brl(data.total_custo ?? 0)}</Text>
            </View>
          </View>

          {/* Sumário */}
          <View style={s.tocBlock}>
            <Text style={s.coverSectionLabel}>Sumário</Text>
            {[
              { n: '01', title: 'Marca em uma página', sub: 'Identidade · síntese do branding', page: 2 },
              { n: '02', title: 'Onde você está agora', sub: 'Diagnóstico · leitura geral', page: 3 },
              { n: '03', title: 'Como usar este planejamento', sub: 'Guia de leitura · princípios', page: 4 },
              { n: '04', title: 'Três prioridades do mês', sub: 'Onde concentrar 80% do esforço', page: 5 },
              { n: '05', title: 'Cronograma 30 dias', sub: 'Distribuição de horas por semana', page: 6 },
              { n: '06', title: 'Métricas e riscos', sub: 'O que medir · o que pode sair do trilho', page: 7 },
              { n: '07', title: 'Stack de comunicação', sub: 'Pilares · ferramentas · primeiro movimento', page: 8 },
            ].map((row, i) => (
              <View key={i} style={s.tocRow} wrap={false}>
                <Text style={s.tocNumber}>{row.n}</Text>
                <Text style={s.tocTitle}>{row.title}</Text>
                <Text style={s.tocSubtitle}>{row.sub}</Text>
                <Text style={s.tocPage}>{row.page}</Text>
              </View>
            ))}
          </View>
        </View>
      </Page>

      {/* ───────── 01 · Marca em uma página ───────── */}
      <Page size={A4} style={s.page}>
        <PageHeader tag="01 · Identidade" empresa={empresa} />
        <PageTitle title="Marca em uma página" subtitle="A síntese do seu Branding." />

        <View style={s.twoCol}>
          <View style={s.col}>
            <Text style={s.fieldLabel}>Missão</Text>
            <Text style={s.fieldValue}>{cleanRefs(marca.missao) || 'a definir'}</Text>
          </View>
          <View style={[s.col, s.colLast]}>
            <Text style={s.fieldLabel}>Visão</Text>
            <Text style={s.fieldValue}>{cleanRefs(marca.visao) || 'a definir'}</Text>
          </View>
        </View>

        {(marca.valores ?? []).length > 0 ? (
          <View wrap={false}>
            <Text style={s.fieldLabel}>Valores</Text>
            <View style={{ flexDirection: 'row', marginBottom: 8 }}>
              {marca.valores.slice(0, 4).map((v, i, arr) => (
                <View
                  key={i}
                  style={{
                    flex: 1,
                    paddingVertical: 6,
                    paddingHorizontal: 8,
                    backgroundColor: C.cardSoft,
                    borderLeftWidth: 2,
                    borderLeftColor: C.red,
                    marginRight: i < arr.length - 1 ? 5 : 0,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 9,
                      fontWeight: 700,
                      color: C.ink,
                      marginBottom: 2,
                    }}
                  >
                    {cleanRefs(v.nome)}
                  </Text>
                  <Text style={{ fontSize: 8, color: C.mid, lineHeight: 1.35 }}>
                    {cleanRefs(v.explicacao)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {marca.golden_circle ? (
          <>
            <Text style={s.fieldLabel}>Golden Circle</Text>
            <View
              style={{
                flexDirection: 'row',
                marginBottom: 10,
                borderWidth: 0.6,
                borderColor: C.line,
              }}
            >
              {[
                { label: 'Por quê', value: marca.golden_circle.por_que },
                { label: 'Como', value: marca.golden_circle.como },
                { label: 'O quê', value: marca.golden_circle.o_que },
              ].map((g, i) => (
                <View
                  key={i}
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    borderRightWidth: i < 2 ? 0.6 : 0,
                    borderRightColor: C.line,
                  }}
                >
                  <Text style={[s.fieldLabel, { color: C.red, marginBottom: 3 }]}>{g.label}</Text>
                  <Text style={[s.fieldValue, { fontSize: 9 }]}>{cleanRefs(g.value) || '—'}</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {marca.posicionamento ? (
          <>
            <Text style={s.fieldLabel}>Posicionamento</Text>
            <Text style={[s.fieldValue, { marginBottom: 8 }]}>{cleanRefs(marca.posicionamento)}</Text>
          </>
        ) : null}

        {marca.diferenciacao_principal?.forma || marca.diferenciacao_principal?.descricao ? (
          <>
            <Text style={s.fieldLabel}>Diferenciação principal</Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                marginBottom: 10,
                paddingVertical: 6,
                paddingHorizontal: 10,
                borderLeftWidth: 3,
                borderLeftColor: C.red,
                backgroundColor: C.cardSoft,
              }}
            >
              {marca.diferenciacao_principal.forma ? (
                <Text
                  style={{
                    fontSize: 8.5,
                    fontWeight: 700,
                    letterSpacing: 1.2,
                    textTransform: 'uppercase',
                    color: C.red,
                    marginRight: 10,
                  }}
                >
                  {marca.diferenciacao_principal.forma}
                </Text>
              ) : null}
              <Text style={[s.fieldValue, { flex: 1 }]}>
                {cleanRefs(marca.diferenciacao_principal.descricao) || '—'}
              </Text>
            </View>
          </>
        ) : null}

        {marca.tom_de_voz_sintese ? (
          <>
            <Text style={s.fieldLabel}>Tom de voz</Text>
            <Text style={[s.fieldValue, { marginBottom: 10 }]}>{cleanRefs(marca.tom_de_voz_sintese)}</Text>
          </>
        ) : null}

        {(marca.palavras_sempre ?? []).length > 0 || (marca.palavras_nunca ?? []).length > 0 ? (
          <View style={s.twoCol}>
            <View style={s.col}>
              <Text style={s.fieldLabel}>Sempre dizer</Text>
              <View style={s.pillRow}>
                {(marca.palavras_sempre ?? []).map((w, i) => (
                  <Text key={i} style={s.pill}>
                    {w}
                  </Text>
                ))}
              </View>
            </View>
            <View style={[s.col, s.colLast]}>
              <Text style={s.fieldLabel}>Nunca dizer</Text>
              <View style={s.pillRow}>
                {(marca.palavras_nunca ?? []).map((w, i) => (
                  <Text key={i} style={s.pill}>
                    {w}
                  </Text>
                ))}
              </View>
            </View>
          </View>
        ) : null}

        {marca.icp ? (
          <>
            <Text style={s.fieldLabel}>ICP</Text>
            <View
              style={{
                borderWidth: 0.6,
                borderColor: C.line,
                paddingVertical: 8,
                paddingHorizontal: 10,
              }}
            >
              <View style={s.twoCol}>
                <View style={s.col}>
                  <Text style={s.fieldLabel}>Segmento</Text>
                  <Text style={s.fieldValue}>{cleanRefs(marca.icp.segmento) || '—'}</Text>
                </View>
                <View style={[s.col, s.colLast]}>
                  <Text style={s.fieldLabel}>Faixa</Text>
                  <Text style={s.fieldValue}>{cleanRefs(marca.icp.faixa) || '—'}</Text>
                </View>
              </View>
              <View style={s.twoCol}>
                <View style={s.col}>
                  <Text style={s.fieldLabel}>Decisor</Text>
                  <Text style={s.fieldValue}>{cleanRefs(marca.icp.decisor) || '—'}</Text>
                </View>
                <View style={[s.col, s.colLast]}>
                  <Text style={s.fieldLabel}>Dor principal</Text>
                  <Text style={s.fieldValue}>{cleanRefs(marca.icp.dor_principal) || '—'}</Text>
                </View>
              </View>
            </View>
          </>
        ) : null}

        <PageFooter empresa={empresa} />
      </Page>

      {/* ───────── 02 · Diagnóstico ───────── */}
      <Page size={A4} style={s.page}>
        <PageHeader tag="02 · Diagnóstico" empresa={empresa} />
        <PageTitle title="Onde você está agora" subtitle="Leitura geral antes de executar." />
        {(data.diagnostico?.paragrafos ?? []).slice(0, 3).map((p, i) => (
          <Text key={i} style={s.paragraph}>
            {cleanRefs(p)}
          </Text>
        ))}
        {data.diagnostico?.grande_aposta ? (
          <View style={[s.highlight, { marginTop: 16 }]}>
            <Text style={s.highlightLabel}>A grande aposta dos 30 dias</Text>
            <Text style={s.highlightText}>{cleanRefs(data.diagnostico.grande_aposta)}</Text>
          </View>
        ) : null}

        {/* Inventário de ativos: Prontos · Para refinar · Pontos de atenção */}
        {((data.ativos_status?.prontos ?? []).length > 0 ||
          (data.ativos_status?.refinar ?? []).length > 0 ||
          (data.ativos_status?.gaps ?? []).length > 0) ? (
          <View style={{ marginTop: 18 }}>
            <Text style={s.coverSectionLabel}>Inventário de ativos</Text>
            <Text style={[s.fieldValue, { color: C.mid, fontSize: 9.5, marginBottom: 10 }]}>
              O que você construiu no programa, o que precisa de polimento, e o que ainda falta.
            </Text>

            {(data.ativos_status?.prontos ?? []).length > 0 ? (
              <View style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
                  <View style={{ width: 6, height: 6, backgroundColor: C.red, marginRight: 6 }} />
                  <Text
                    style={{
                      fontSize: 8.5,
                      fontWeight: 700,
                      letterSpacing: 1.4,
                      textTransform: 'uppercase',
                      color: C.ink,
                    }}
                  >
                    Prontos para o mercado
                  </Text>
                </View>
                <View style={s.pillRow}>
                  {data.ativos_status.prontos.slice(0, 12).map((p, i) => (
                    <Text key={i} style={s.pill}>
                      {cleanRefs(p.ativo)}
                    </Text>
                  ))}
                </View>
              </View>
            ) : null}

            {(data.ativos_status?.refinar ?? []).length > 0 ? (
              <View style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
                  <View style={{ width: 6, height: 6, backgroundColor: C.mid, marginRight: 6 }} />
                  <Text
                    style={{
                      fontSize: 8.5,
                      fontWeight: 700,
                      letterSpacing: 1.4,
                      textTransform: 'uppercase',
                      color: C.ink,
                    }}
                  >
                    Para refinar antes de ativar
                  </Text>
                </View>
                {data.ativos_status.refinar.slice(0, 5).map((r, i) => (
                  <View key={i} style={[s.bullet, { marginBottom: 3 }]} wrap={false}>
                    <Text style={[s.bulletDot, { color: C.mid }]}>›</Text>
                    <Text style={[s.bulletText, { fontSize: 9.5 }]}>
                      <Text style={{ fontWeight: 700, color: C.ink }}>{cleanRefs(r.ativo)} </Text>
                      <Text style={{ color: C.mid }}>— {cleanRefs(r.falta)}</Text>
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {(data.ativos_status?.gaps ?? []).length > 0 ? (
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
                  <View style={{ width: 6, height: 6, backgroundColor: C.dim, marginRight: 6 }} />
                  <Text
                    style={{
                      fontSize: 8.5,
                      fontWeight: 700,
                      letterSpacing: 1.4,
                      textTransform: 'uppercase',
                      color: C.ink,
                    }}
                  >
                    Pontos de atenção · gaps
                  </Text>
                </View>
                <View style={s.pillRow}>
                  {data.ativos_status.gaps.slice(0, 8).map((g, i) => (
                    <Text
                      key={i}
                      style={[s.pill, { backgroundColor: C.card, color: C.red, fontWeight: 700 }]}
                    >
                      {cleanRefs(g)}
                    </Text>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        <PageFooter empresa={empresa} />
      </Page>

      {/* ───────── 03 · Como usar o planejamento ───────── */}
      <Page size={A4} style={s.page}>
        <PageHeader tag="03 · Guia de leitura" empresa={empresa} />
        <PageTitle title="Como usar este planejamento" subtitle="Antes de executar, leia esta página." />

        {(data.diagnostico?.como_usar ?? []).length > 0 ? (
          <>
            <Text style={s.coverSectionLabel}>Princípios de uso</Text>
            {data.diagnostico.como_usar.slice(0, 5).map((c, i) => (
              <View key={i} style={[s.bullet, { marginBottom: 8 }]}>
                <Text style={[s.bulletDot, { color: C.red, fontSize: 11 }]}>›</Text>
                <Text style={[s.bulletText, { fontSize: 10.5 }]}>{cleanRefs(c)}</Text>
              </View>
            ))}
          </>
        ) : null}

        <Text style={[s.coverSectionLabel, { marginTop: 18 }]}>Estrutura</Text>
        <View style={s.bullet}>
          <Text style={[s.bulletDot, { color: C.red }]}>·</Text>
          <Text style={s.bulletText}>
            <Text style={{ fontWeight: 700, color: C.ink }}>Prioridades</Text>
            <Text style={{ color: C.mid }}> — onde concentrar 80% do esforço.</Text>
          </Text>
        </View>
        <View style={s.bullet}>
          <Text style={[s.bulletDot, { color: C.red }]}>·</Text>
          <Text style={s.bulletText}>
            <Text style={{ fontWeight: 700, color: C.ink }}>Cronograma 30 dias</Text>
            <Text style={{ color: C.mid }}> — distribuição de horas e entregáveis por semana.</Text>
          </Text>
        </View>
        <View style={s.bullet}>
          <Text style={[s.bulletDot, { color: C.red }]}>·</Text>
          <Text style={s.bulletText}>
            <Text style={{ fontWeight: 700, color: C.ink }}>Métricas e riscos</Text>
            <Text style={{ color: C.mid }}> — KPIs com baseline + meta, e os 3 maiores riscos.</Text>
          </Text>
        </View>
        <View style={s.bullet}>
          <Text style={[s.bulletDot, { color: C.red }]}>·</Text>
          <Text style={s.bulletText}>
            <Text style={{ fontWeight: 700, color: C.ink }}>Stack de comunicação</Text>
            <Text style={{ color: C.mid }}> — pilares de conteúdo, ferramentas e o primeiro movimento.</Text>
          </Text>
        </View>

        {/* Ritual semanal + Equipe envolvida (2 colunas) */}
        <View style={[s.twoCol, { marginTop: 18 }]}>
          {data.cadencia_revisao ? (
            <View style={s.col}>
              <Text style={s.coverSectionLabel}>Ritual semanal sugerido</Text>
              <View style={[s.highlight, { marginTop: 0, paddingVertical: 10 }]}>
                <Text style={[s.highlightText, { fontSize: 10, fontWeight: 500 }]}>
                  {cleanRefs(data.cadencia_revisao)}
                </Text>
              </View>
            </View>
          ) : null}
          {(data.pessoas?.matriz_raci ?? []).length > 0 ? (
            <View style={[s.col, s.colLast]}>
              <Text style={s.coverSectionLabel}>Equipe envolvida</Text>
              <View style={s.pillRow}>
                {Array.from(
                  new Set(
                    (data.pessoas.matriz_raci ?? [])
                      .flatMap((r) => [r.responsavel, r.aprovador])
                      .filter((x): x is string => !!x && x.trim().length > 0),
                  ),
                ).slice(0, 8).map((role, i) => (
                  <Text key={i} style={s.pill}>{cleanRefs(role)}</Text>
                ))}
              </View>
            </View>
          ) : null}
        </View>

        {/* Dashboard mínimo */}
        {(data.dashboard_minimo ?? []).length > 0 ? (
          <View style={{ marginTop: 14 }}>
            <Text style={s.coverSectionLabel}>Dashboard mínimo</Text>
            {data.dashboard_minimo.slice(0, 4).map((d, i) => (
              <View key={i} style={s.bullet}>
                <Text style={[s.bulletDot, { color: C.red }]}>·</Text>
                <Text style={s.bulletText}>{cleanRefs(d)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {data.coverage_note ? (
          <View style={[s.highlight, { marginTop: 16 }]}>
            <Text style={s.highlightLabel}>Origem dos dados</Text>
            <Text style={[s.highlightText, { fontSize: 9.5, fontWeight: 400 }]}>{cleanRefs(data.coverage_note)}</Text>
          </View>
        ) : null}

        <PageFooter empresa={empresa} />
      </Page>

      {/* ───────── 04 · Prioridades ───────── */}
      <Page size={A4} style={s.page}>
        <PageHeader tag="04 · Prioridades" empresa={empresa} />
        <PageTitle title="Três prioridades do mês" subtitle="Onde concentrar 80% do esforço." />
        {(data.prioridades ?? []).slice(0, 3).map((p, i) => (
          <View key={i} style={s.prioCard} wrap={false}>
            <Text style={s.prioNumber}>{i + 1}</Text>
            <View style={s.prioBody}>
              <View style={s.prioTagRow}>
                <Text style={s.prioTag}>{p.tag}</Text>
              </View>
              <Text style={s.prioTitle}>{cleanRefs(p.titulo)}</Text>
              <Text style={s.prioPorque}>{cleanRefs(p.porque)}</Text>
              {(p.ativos_que_entram ?? []).length > 0 ? (
                <View style={{ marginBottom: 6 }}>
                  <Text style={[s.prioFooterLabel, { marginBottom: 3 }]}>ATIVOS QUE ENTRAM</Text>
                  <View style={[s.pillRow, { marginBottom: 0 }]}>
                    {p.ativos_que_entram.slice(0, 4).map((a, j) => (
                      <Text key={j} style={[s.pill, { fontSize: 8.5, paddingVertical: 2 }]}>
                        {cleanRefs(a)}
                      </Text>
                    ))}
                  </View>
                </View>
              ) : null}
              {p.impacto_esperado ? (
                <View style={s.prioFooterRow}>
                  <Text style={s.prioFooterLabel}>IMPACTO →</Text>
                  <Text style={s.prioFooterText}>{cleanRefs(p.impacto_esperado)}</Text>
                </View>
              ) : null}
              {p.risco_de_nao_agir ? (
                <View style={[s.prioFooterRow, { marginTop: 3 }]}>
                  <Text style={s.prioFooterLabel}>RISCO →</Text>
                  <Text style={s.prioFooterText}>{cleanRefs(p.risco_de_nao_agir)}</Text>
                </View>
              ) : null}
            </View>
          </View>
        ))}
        <PageFooter empresa={empresa} />
      </Page>

      {/* ───────── 05 · Cronograma 30 dias ───────── */}
      <Page size={A4} style={s.page}>
        <PageHeader tag="05 · Cronograma" empresa={empresa} />
        <PageTitle title="Cronograma 30 dias" subtitle="Distribuição de horas por semana." />

        {/* Slim chart: bars + labels in one row */}
        <View style={s.chartFrame}>
          {semanas.map((w, i) => {
            const hours = (w.entregaveis ?? []).reduce((a, e) => a + (e.horas ?? 0), 0);
            const h = Math.max(2, Math.round((hours / maxHoras) * 40));
            return (
              <View key={i} style={s.chartBarSlot}>
                <View style={[s.chartBar, { height: h }]} />
              </View>
            );
          })}
        </View>
        <View style={s.chartLabelRow}>
          {semanas.map((w, i) => {
            const hours = (w.entregaveis ?? []).reduce((a, e) => a + (e.horas ?? 0), 0);
            return (
              <View key={i} style={s.chartLabelSlot}>
                <Text style={s.chartLabelTop}>{hours}h</Text>
                <Text style={s.chartLabelBot}>S{w.numero} · {w.tema}</Text>
              </View>
            );
          })}
        </View>

        {/* 2×2 grid of week cards */}
        {[0, 2].map((rowStart) => (
          <View
            key={rowStart}
            style={{ flexDirection: 'row', marginBottom: 8 }}
            wrap={false}
          >
            {semanas.slice(rowStart, rowStart + 2).map((w, idx) => (
              <View
                key={w.numero}
                style={[
                  s.weekCard,
                  {
                    flex: 1,
                    marginBottom: 0,
                    marginRight: idx === 0 ? 8 : 0,
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                  },
                ]}
              >
                <View style={[s.weekHead, { marginBottom: 4 }]}>
                  <Text style={[s.weekNumber, { fontSize: 16, marginRight: 8 }]}>S{w.numero}</Text>
                  <Text style={[s.weekTema, { fontSize: 11, marginRight: 6 }]}>{w.tema}</Text>
                  <Text style={s.weekDias}>{w.dias}</Text>
                </View>
                {w.frase_tema ? (
                  <Text style={[s.weekFrase, { fontSize: 8.5, marginBottom: 5 }]}>
                    {w.frase_tema}
                  </Text>
                ) : null}
                {(w.entregaveis ?? []).slice(0, 4).map((e, j) => (
                  <View key={j} style={[s.entrega, { marginBottom: 2 }]}>
                    <Text style={s.entregaDot}>·</Text>
                    <Text style={[s.entregaTitle, { fontSize: 8.5 }]}>
                      {cleanRefs(e.titulo)}
                      {e.horas ? (
                        <Text style={[s.entregaMeta, { fontSize: 7.5 }]}> · {e.horas}h</Text>
                      ) : null}
                    </Text>
                  </View>
                ))}
                {w.destaque?.titulo ? (
                  <View
                    style={{
                      marginTop: 5,
                      paddingTop: 4,
                      paddingHorizontal: 6,
                      paddingBottom: 4,
                      borderLeftWidth: 2,
                      borderLeftColor: C.red,
                      backgroundColor: C.cardSoft,
                    }}
                  >
                    <Text style={[s.weekKpiLabel, { marginBottom: 1, fontSize: 7 }]}>DESTAQUE</Text>
                    <Text style={{ fontSize: 8.5, fontWeight: 700, color: C.ink, lineHeight: 1.35 }}>
                      {cleanRefs(w.destaque.titulo)}
                    </Text>
                  </View>
                ) : null}
                {w.kpi_semanal ? (
                  <View style={[s.weekKpiRow, { marginTop: 5, paddingTop: 4 }]}>
                    <Text style={[s.weekKpiLabel, { fontSize: 7 }]}>KPI</Text>
                    <Text style={[s.weekKpiText, { fontSize: 8.5 }]}>{cleanRefs(w.kpi_semanal)}</Text>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ))}

        {/* Resumo de execução: total horas + custo + insight do mês */}
        <View
          style={{
            marginTop: 6,
            flexDirection: 'row',
            borderTopWidth: 0.6,
            borderTopColor: C.line,
            paddingTop: 10,
          }}
        >
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={s.coverSummaryLabel}>Horas totais</Text>
            <Text style={[s.coverSummaryValue, { fontSize: 16 }]}>{data.total_horas ?? 0}h</Text>
          </View>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={s.coverSummaryLabel}>Custo estimado</Text>
            <Text style={[s.coverSummaryValue, { fontSize: 16 }]}>{brl(data.total_custo ?? 0)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.coverSummaryLabel}>Entregáveis</Text>
            <Text style={[s.coverSummaryValue, { fontSize: 16 }]}>
              {semanas.reduce((n, w) => n + (w.entregaveis?.length ?? 0), 0)}
            </Text>
          </View>
        </View>

        <PageFooter empresa={empresa} />
      </Page>

      {/* ───────── 06 · Métricas e Riscos ───────── */}
      <Page size={A4} style={s.page}>
        <PageHeader tag="06 · Métricas e Riscos" empresa={empresa} />
        <PageTitle title="Métricas e riscos" subtitle="O que medir e o que pode sair do trilho." />

        {(data.kpis ?? []).length > 0 ? (
          <>
            <Text style={s.coverSectionLabel}>KPIs</Text>
            <View style={[s.tableRow, s.tableHead]}>
              <Text style={[s.tableHeadCell, { flex: 2 }]}>Métrica</Text>
              <Text style={[s.tableHeadCell, { flex: 1 }]}>Baseline</Text>
              <Text style={[s.tableHeadCell, { flex: 1 }]}>Meta</Text>
              <Text style={[s.tableHeadCell, { flex: 1.4 }]}>Onde coletar</Text>
              <Text style={[s.tableHeadCell, { flex: 1 }]}>Cadência</Text>
            </View>
            {data.kpis.map((k, i) => (
              <View key={i} style={s.tableRow}>
                <Text style={[s.tableCell, { flex: 2, fontWeight: 600 }]}>{cleanRefs(k.metrica)}</Text>
                <Text style={[s.tableCell, { flex: 1, color: C.mid }]}>{k.baseline}</Text>
                <Text style={[s.tableCell, { flex: 1, color: C.red, fontWeight: 700 }]}>{k.meta}</Text>
                <Text style={[s.tableCell, { flex: 1.4, color: C.mid, fontSize: 8.5 }]}>
                  {cleanRefs(k.fonte) || '—'}
                </Text>
                <Text style={[s.tableCell, { flex: 1, color: C.mid }]}>{k.cadencia}</Text>
              </View>
            ))}
          </>
        ) : null}

        {(data.riscos?.top3 ?? []).length > 0 ? (
          <>
            <Text style={[s.coverSectionLabel, { marginTop: 18 }]}>Top 3 riscos</Text>
            {data.riscos.top3.map((r, i) => {
              const barColor =
                r.probabilidade === 'alta' ? C.red : r.probabilidade === 'media' ? C.mid : C.dim;
              return (
                <View key={i} style={[s.riskRow, { marginBottom: 8, alignItems: 'flex-start' }]} wrap={false}>
                  <View style={[s.riskBar, { backgroundColor: barColor }]} />
                  <View style={s.riskBody}>
                    <Text style={s.riskTitle}>
                      {cleanRefs(r.risco)}
                      <Text style={[s.riskMeta, { fontWeight: 600 }]}>  · {r.probabilidade}</Text>
                    </Text>
                    {r.evidencia ? (
                      <Text style={[s.riskMeta, { marginTop: 1 }]}>
                        <Text style={{ fontWeight: 700, color: C.mid }}>Evidência: </Text>
                        {cleanRefs(r.evidencia)}
                      </Text>
                    ) : null}
                    {r.mitigacao ? (
                      <Text style={[s.riskMeta, { marginTop: 1 }]}>
                        <Text style={{ fontWeight: 700, color: C.red }}>Mitigação: </Text>
                        {cleanRefs(r.mitigacao)}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </>
        ) : null}

        {/* Objeções + Gatilhos em 2 colunas no rodapé */}
        {((data.riscos?.objecoes_antecipadas ?? []).length > 0 ||
          (data.riscos?.gatilhos_reprogramacao ?? []).length > 0) ? (
          <View style={[s.twoCol, { marginTop: 18 }]}>
            {(data.riscos?.objecoes_antecipadas ?? []).length > 0 ? (
              <View style={s.col}>
                <Text style={s.coverSectionLabel}>Objeções antecipadas</Text>
                {data.riscos.objecoes_antecipadas.slice(0, 3).map((o, i) => (
                  <View key={i} style={{ marginBottom: 6 }} wrap={false}>
                    <Text style={{ fontSize: 9, fontWeight: 700, color: C.ink }}>
                      “{cleanRefs(o.objecao)}”
                    </Text>
                    <Text style={{ fontSize: 9, color: C.mid, lineHeight: 1.45, marginTop: 1 }}>
                      <Text style={{ fontWeight: 700, color: C.red }}>R: </Text>
                      {cleanRefs(o.resposta)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : <View style={s.col} />}
            {(data.riscos?.gatilhos_reprogramacao ?? []).length > 0 ? (
              <View style={[s.col, s.colLast]}>
                <Text style={s.coverSectionLabel}>Gatilhos de reprogramação</Text>
                {data.riscos.gatilhos_reprogramacao.slice(0, 3).map((g, i) => (
                  <View key={i} style={s.bullet} wrap={false}>
                    <Text style={[s.bulletDot, { color: C.red }]}>›</Text>
                    <Text style={[s.bulletText, { fontSize: 9 }]}>{cleanRefs(g)}</Text>
                  </View>
                ))}
              </View>
            ) : <View style={[s.col, s.colLast]} />}
          </View>
        ) : null}

        <PageFooter empresa={empresa} />
      </Page>

      {/* ───────── 07 · Stack de comunicação ───────── */}
      <Page size={A4} style={s.page}>
        <PageHeader tag="07 · Stack de comunicação" empresa={empresa} />
        <PageTitle title="Stack de comunicação" subtitle="Pilares, ferramentas e onde começar." />

        {/* Pilares (esquerda) + Calendário (direita) lado a lado */}
        <View style={[s.twoCol, { marginBottom: 12 }]}>
          {(data.comunicacao?.pilares_conteudo ?? []).length > 0 ? (
            <View style={s.col}>
              <Text style={s.coverSectionLabel}>Pilares de conteúdo</Text>
              <View style={[s.pillRow, { marginBottom: 0 }]}>
                {data.comunicacao.pilares_conteudo.map((p, i) => (
                  <Text key={i} style={[s.pill, s.pillRed, { fontSize: 8.5 }]}>
                    {cleanRefs(p)}
                  </Text>
                ))}
              </View>
            </View>
          ) : <View style={s.col} />}

          {(data.comunicacao?.calendario ?? []).length > 0 ? (
            <View style={[s.col, s.colLast]}>
              <Text style={s.coverSectionLabel}>Calendário de comunicação</Text>
              {data.comunicacao.calendario.slice(0, 4).map((w) => (
                <View
                  key={w.semana}
                  style={{
                    flexDirection: 'row',
                    borderBottomWidth: 0.4,
                    borderBottomColor: C.line,
                    paddingVertical: 3,
                  }}
                  wrap={false}
                >
                  <View style={{ width: 26 }}>
                    <Text style={{ fontSize: 9, fontWeight: 700, color: C.red }}>S{w.semana}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    {(w.pecas ?? []).slice(0, 1).map((peca, i) => (
                      <Text key={i} style={{ fontSize: 8.5, color: C.ink, lineHeight: 1.4 }}>
                        <Text style={{ fontWeight: 700, color: C.red }}>D+{peca.dia_relativo}</Text>
                        <Text style={{ color: C.mid }}> · {peca.canal} — </Text>
                        <Text>{cleanRefs(peca.titulo)}</Text>
                      </Text>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          ) : <View style={[s.col, s.colLast]} />}
        </View>

        {/* Stack — denser rows */}
        {(data.stack?.itens ?? []).length > 0 ? (
          <>
            <Text style={s.coverSectionLabel}>Stack</Text>
            <View style={[s.tableRow, s.tableHead, { paddingVertical: 4 }]}>
              <Text style={[s.tableHeadCell, { flex: 1.5 }]}>Função</Text>
              <Text style={[s.tableHeadCell, { flex: 1.4 }]}>Situação atual</Text>
              <Text style={[s.tableHeadCell, { flex: 1.7 }]}>Recurso necessário</Text>
              <Text style={[s.tableHeadCell, { flex: 0.7 }]}>Prioridade</Text>
            </View>
            {data.stack.itens.slice(0, 8).map((it, i) => {
              const prioColor =
                it.prioridade === 'alta' ? C.red : it.prioridade === 'media' ? C.mid : C.dim;
              return (
                <View key={i} style={[s.tableRow, { paddingVertical: 4 }]} wrap={false}>
                  <Text style={[s.tableCell, { flex: 1.5, fontWeight: 600, fontSize: 8.5 }]}>
                    {cleanRefs(it.funcao)}
                  </Text>
                  <Text style={[s.tableCell, { flex: 1.4, color: C.mid, fontSize: 8.5, lineHeight: 1.3 }]}>
                    {cleanRefs(it.atual) || '—'}
                  </Text>
                  <Text style={[s.tableCell, { flex: 1.7, fontSize: 8.5, lineHeight: 1.3 }]}>
                    {cleanRefs(it.recomendado)}
                  </Text>
                  <Text
                    style={[s.tableCell, { flex: 0.7, color: prioColor, fontWeight: 700, textTransform: 'uppercase', fontSize: 8 }]}
                  >
                    {it.prioridade}
                  </Text>
                </View>
              );
            })}
          </>
        ) : null}

        {/* Primeiro movimento + Integrações mínimas (BAIXO, lado a lado) */}
        <View style={[s.twoCol, { marginTop: 10 }]}>
          {data.stack?.primeiro_movimento ? (
            <View style={s.col}>
              <View style={[s.highlight, { marginTop: 0, marginBottom: 0 }]}>
                <Text style={s.highlightLabel}>Primeiro movimento</Text>
                <Text style={[s.highlightText, { fontSize: 10 }]}>
                  {cleanRefs(data.stack.primeiro_movimento)}
                </Text>
              </View>
            </View>
          ) : <View style={s.col} />}

          {(data.stack?.integracoes_minimas ?? []).length > 0 ? (
            <View style={[s.col, s.colLast]}>
              <Text style={s.coverSectionLabel}>Integrações mínimas</Text>
              {data.stack.integracoes_minimas.slice(0, 5).map((it, i) => (
                <View key={i} style={s.bullet}>
                  <Text style={[s.bulletDot, { color: C.red }]}>›</Text>
                  <Text style={[s.bulletText, { fontSize: 9.5 }]}>{cleanRefs(it)}</Text>
                </View>
              ))}
            </View>
          ) : <View style={[s.col, s.colLast]} />}
        </View>

        <PageFooter empresa={empresa} />
      </Page>
    </Document>
  );
}
