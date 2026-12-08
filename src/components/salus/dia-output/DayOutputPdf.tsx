import { Buffer } from 'buffer';
if (!globalThis.Buffer) globalThis.Buffer = Buffer;

import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer';
import salusLogo from '@/assets/pulso-principal-dark-theme.png';
import type {
  ActivityRecapBlock,
  SalusDiaOutput,
  SalusOutputAtividade,
} from '@/integrations/supabase/salus-types';
import { C } from './dia-output-tokens';

// Traffic-light tints used by the `numeros` block. Kept inline (not in
// dia-output-tokens) because they're only meaningful inside activity recaps.
const RECAP_FAROL: Record<'verde' | 'amarelo' | 'vermelho', { bg: string; bar: string; ink: string }> = {
  verde:    { bg: '#142713', bar: '#34D399', ink: '#86EFAC' },
  amarelo:  { bg: '#2A2210', bar: '#F59E0B', ink: '#FCD34D' },
  vermelho: { bg: '#2A1414', bar: '#F87171', ink: '#FCA5A5' },
};

// ── Asset / font registration ───────────────────────────────────────────
const isBrowser = typeof window !== 'undefined';
const fontPath = (file: string): string => {
  if (isBrowser) return `/fonts/${file}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cwd = (globalThis as any)?.process?.cwd?.() ?? '.';
  return `${cwd}/public/fonts/${file}`;
};
Font.register({
  family: 'Sora',
  fonts: [
    { src: fontPath('Sora-Regular.ttf'), fontWeight: 400 },
    { src: fontPath('Sora-SemiBold.ttf'), fontWeight: 600 },
    { src: fontPath('Sora-Bold.ttf'), fontWeight: 700 },
  ],
});
Font.register({ family: 'Symbols', src: fontPath('NotoSansSymbols2-Regular.ttf') });
Font.registerHyphenationCallback((w: string) => [w]);

const A4: [number, number] = [595.28, 841.89];

// ── Styles ──────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  // Cover
  cover: {
    fontFamily: ['Sora', 'Symbols'],
    paddingTop: 0, paddingBottom: 0, paddingHorizontal: 0,
    color: C.ink, backgroundColor: C.pageBg,
  },
  coverBand: {
    backgroundColor: C.pageBg, paddingTop: 48, paddingBottom: 52, paddingHorizontal: 48,
    borderBottomWidth: 3, borderBottomColor: C.accent,
  },
  salusLogo: { width: 168, height: 48, marginBottom: 36 },
  coverEyebrow: {
    color: C.accentBright, fontSize: 9, fontWeight: 700, letterSpacing: 3,
    textTransform: 'uppercase', marginBottom: 14,
  },
  coverTitle: { color: C.white, fontSize: 32, fontWeight: 700, lineHeight: 1.08, marginBottom: 12 },
  coverSub: { color: C.ink, fontSize: 13, fontWeight: 400, opacity: 0.86, lineHeight: 1.5 },

  coverBody: { paddingTop: 36, paddingHorizontal: 48, paddingBottom: 48 },
  coverEmpresa: { fontSize: 22, fontWeight: 700, color: C.white, marginBottom: 4 },
  coverEmpresario: { fontSize: 11, color: C.mid, fontWeight: 600, marginBottom: 22 },

  coverSummaryRow: { flexDirection: 'row', marginTop: 16 },
  coverSummaryCell: { flex: 1, borderTopWidth: 2, borderTopColor: C.accent, paddingTop: 8, marginRight: 12 },
  coverSummaryLabel: {
    fontSize: 8, fontWeight: 700, color: C.mid, letterSpacing: 1.2,
    textTransform: 'uppercase', marginBottom: 4,
  },
  coverSummaryValue: { fontSize: 18, fontWeight: 700, color: C.white },

  coverSectionLabel: {
    color: C.accentBright, fontSize: 8, fontWeight: 700, letterSpacing: 2,
    textTransform: 'uppercase', marginBottom: 6,
  },

  // Sumário (TOC)
  tocBlock: { marginTop: 28 },
  tocRow: {
    flexDirection: 'row', alignItems: 'baseline',
    paddingVertical: 5, borderBottomWidth: 0.4, borderBottomColor: C.line,
  },
  tocNumber: { fontSize: 9, fontWeight: 700, color: C.accent, letterSpacing: 1, width: 26 },
  tocTitle: { flex: 1, fontSize: 10, color: C.ink, fontWeight: 600 },
  tocSubtitle: { fontSize: 8.5, color: C.mid, marginRight: 10 },
  tocPage: { fontSize: 9, fontWeight: 700, color: C.ink, width: 22, textAlign: 'right' },

  // Inner pages
  page: {
    fontFamily: ['Sora', 'Symbols'], backgroundColor: C.pageBg,
    paddingTop: 38, paddingBottom: 44, paddingHorizontal: 42,
    fontSize: 10, color: C.ink, lineHeight: 1.5,
  },
  pageHeader: {
    flexDirection: 'row', alignItems: 'center',
    borderBottomWidth: 0.6, borderBottomColor: C.line,
    paddingBottom: 8, marginBottom: 16,
  },
  pageHeaderTag: {
    fontSize: 8, fontWeight: 700, letterSpacing: 2.4, textTransform: 'uppercase',
    color: C.accentBright, flex: 1,
  },
  pageHeaderEmpresa: { fontSize: 8, color: C.mid, fontWeight: 600 },
  pageTitle: { fontSize: 22, fontWeight: 700, color: C.white, marginBottom: 8 },
  pageSubtitle: { fontSize: 10.5, color: C.mid, marginBottom: 14, lineHeight: 1.55 },
  sectionDivider: { height: 2, backgroundColor: C.accent, width: 36, marginTop: 4, marginBottom: 18 },

  // Generic
  paragraph: { fontSize: 10, color: C.ink, marginBottom: 8, lineHeight: 1.6 },

  // Bloco activities
  ativWrap: { marginBottom: 18 },
  ativTitle: { fontSize: 11, fontWeight: 700, color: C.white, marginBottom: 2 },
  ativKey: { fontSize: 7.5, color: C.mid, marginBottom: 5, letterSpacing: 0.6 },
  ativHeadline: {
    fontSize: 10, fontWeight: 600, color: C.ink, lineHeight: 1.5,
    marginBottom: 8, paddingLeft: 8, borderLeftWidth: 2, borderLeftColor: C.accent,
  },
  ativBody: { fontSize: 10, color: C.ink, lineHeight: 1.6 },
  ativDivider: { height: 0.4, backgroundColor: C.line, marginBottom: 14 },

  // Per-block scaffolding (structured recap)
  recapBlock: { marginTop: 6, marginBottom: 6 },
  recapLabel: {
    fontSize: 7.5, fontWeight: 700, letterSpacing: 1.4, textTransform: 'uppercase',
    color: C.accentBright, marginBottom: 4,
  },
  recapMicroBox: {
    marginTop: 8, paddingVertical: 6, paddingHorizontal: 10,
    borderLeftWidth: 2, borderLeftColor: C.accent, backgroundColor: C.surface,
  },
  recapMicroLabel: {
    fontSize: 7.5, fontWeight: 700, letterSpacing: 1.4, textTransform: 'uppercase',
    color: C.accentBright, marginBottom: 2,
  },
  recapMicroText: { fontSize: 9.5, color: C.ink, lineHeight: 1.5 },

  // numeros — row of pills with traffic-light tint
  numerosRow: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
  numerosCell: {
    flexGrow: 1, flexShrink: 1, flexBasis: '22%',
    margin: 3, paddingVertical: 6, paddingHorizontal: 8,
    backgroundColor: C.surface, borderLeftWidth: 2, borderLeftColor: C.accent,
  },
  numerosLabel: { fontSize: 7.5, color: C.mid, letterSpacing: 0.6, marginBottom: 2 },
  numerosValue: { fontSize: 13, fontWeight: 700, color: C.white },
  numerosNota: { fontSize: 7.5, color: C.mid, marginTop: 2, lineHeight: 1.35 },

  // quadrantes — grid of cells
  quadGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
  quadCell2: {
    flexBasis: '47%', flexGrow: 1, margin: 3, paddingVertical: 8, paddingHorizontal: 10,
    borderWidth: 0.6, borderColor: C.line, backgroundColor: C.surface,
  },
  quadCell3: {
    flexBasis: '31%', flexGrow: 1, margin: 3, paddingVertical: 8, paddingHorizontal: 10,
    borderWidth: 0.6, borderColor: C.line, backgroundColor: C.surface,
  },
  quadRotulo: { fontSize: 9, fontWeight: 700, color: C.white, marginBottom: 2 },
  quadSubtitulo: { fontSize: 7.5, color: C.mid, letterSpacing: 0.4, marginBottom: 4 },
  quadItem: { fontSize: 8.5, color: C.ink, lineHeight: 1.45, marginBottom: 2 },
  quadEmpty: { fontSize: 8, color: C.mid, opacity: 0.7 },

  // tabela
  tabelaRow: { flexDirection: 'row' },
  tabelaHead: { backgroundColor: C.surfaceMid, borderBottomWidth: 0.6, borderBottomColor: C.line },
  tabelaCell: {
    flex: 1, paddingVertical: 5, paddingHorizontal: 8,
    fontSize: 8.5, color: C.ink, lineHeight: 1.4,
  },
  tabelaHeadCell: {
    fontSize: 7.5, fontWeight: 700, color: C.accentBright,
    letterSpacing: 0.8, textTransform: 'uppercase',
  },
  tabelaBodyRow: {
    borderBottomWidth: 0.3, borderBottomColor: C.line,
  },

  // lista
  listaItem: { flexDirection: 'row', marginBottom: 5, alignItems: 'flex-start' },
  listaBullet: { fontSize: 9, color: C.accent, fontWeight: 700, marginRight: 8, marginTop: 1, width: 14 },
  listaContent: { flex: 1 },
  listaTitle: { fontSize: 9.5, fontWeight: 600, color: C.ink, lineHeight: 1.45 },
  listaDetalhe: { fontSize: 8.5, color: C.mid, lineHeight: 1.45, marginTop: 1 },
  listaRef: {
    fontSize: 7.5, color: C.mid, fontWeight: 600, letterSpacing: 0.5,
    paddingHorizontal: 5, paddingVertical: 1, borderWidth: 0.4, borderColor: C.line,
    alignSelf: 'flex-start', marginTop: 2,
  },

  // cadeia (5 porquês)
  cadeiaStep: { flexDirection: 'row', marginBottom: 4, alignItems: 'flex-start' },
  cadeiaIndex: {
    fontSize: 8, fontWeight: 700, color: C.pageBg, backgroundColor: C.accent,
    width: 16, height: 16, textAlign: 'center', paddingTop: 2, marginRight: 8,
  },
  cadeiaText: { flex: 1, fontSize: 9, color: C.ink, lineHeight: 1.45 },
  cadeiaRoot: {
    marginTop: 8, paddingVertical: 8, paddingHorizontal: 10,
    borderLeftWidth: 3, borderLeftColor: C.accent, backgroundColor: C.accentSoft,
  },
  cadeiaRootLabel: {
    fontSize: 7.5, fontWeight: 700, letterSpacing: 1.4, textTransform: 'uppercase',
    color: C.accentBright, marginBottom: 3,
  },
  cadeiaRootText: { fontSize: 10, color: C.ink, fontWeight: 500, lineHeight: 1.5 },

  // destaque (quote)
  destaqueBox: {
    marginVertical: 4, paddingVertical: 8, paddingHorizontal: 12,
    borderLeftWidth: 3, borderLeftColor: C.accentBright, backgroundColor: C.surface,
  },
  destaqueContexto: {
    fontSize: 7, fontWeight: 700, letterSpacing: 1.4, textTransform: 'uppercase',
    color: C.accentBright, marginBottom: 4,
  },
  destaqueTexto: { fontSize: 10.5, color: C.white, fontWeight: 500, lineHeight: 1.55 },
  destaqueAutor: { fontSize: 7.5, color: C.mid, marginTop: 4, opacity: 0.85 },

  // comparacao (antes / depois)
  compRow: { flexDirection: 'row', marginHorizontal: -4 },
  compCell: {
    flex: 1, margin: 4, paddingVertical: 8, paddingHorizontal: 10,
    borderWidth: 0.6, borderColor: C.line, backgroundColor: C.surface,
  },
  compRotulo: {
    fontSize: 7.5, fontWeight: 700, letterSpacing: 1.4, textTransform: 'uppercase',
    color: C.accentBright, marginBottom: 4,
  },
  compValor: { fontSize: 10, color: C.white, fontWeight: 600, lineHeight: 1.45 },
  compGap: {
    marginTop: 6, paddingTop: 6, borderTopWidth: 0.4, borderTopColor: C.line,
    fontSize: 8.5, color: C.ink, lineHeight: 1.4, opacity: 0.85,
  },

  // Highlight callout (used for gaps and grande aposta)
  highlight: {
    borderLeftWidth: 3, borderLeftColor: C.accent,
    backgroundColor: C.surface,
    paddingVertical: 10, paddingHorizontal: 14, marginBottom: 12,
  },
  highlightLabel: {
    fontSize: 8, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase',
    color: C.accentBright, marginBottom: 4,
  },
  highlightText: { fontSize: 10.5, fontWeight: 500, color: C.ink, lineHeight: 1.5 },

  // Prioridade card (numbered)
  prioCard: {
    flexDirection: 'row', backgroundColor: C.surface,
    borderLeftWidth: 4, borderLeftColor: C.accent,
    paddingVertical: 12, paddingHorizontal: 14, marginBottom: 12,
  },
  prioNumber: {
    width: 26, height: 26, backgroundColor: C.accent, color: C.pageBg,
    fontSize: 12, fontWeight: 700, textAlign: 'center',
    paddingTop: 4, borderRadius: 13, marginRight: 12,
  },
  prioBody: { flex: 1 },
  prioTagRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  prioTag: {
    fontSize: 7.5, fontWeight: 700, letterSpacing: 1.4, textTransform: 'uppercase',
    color: C.pageBg, paddingHorizontal: 7, paddingVertical: 2,
  },
  prioTitle: { fontSize: 12, fontWeight: 700, color: C.white, marginBottom: 4 },
  prioPorque: { fontSize: 9.5, color: C.ink, lineHeight: 1.55, marginBottom: 6, opacity: 0.92 },
  prioFooterRow: { flexDirection: 'row', marginTop: 2 },
  prioFooterLabel: { fontSize: 8, fontWeight: 700, color: C.accentBright, letterSpacing: 0.8, marginRight: 4 },
  prioFooterText: { fontSize: 9, color: C.ink, flex: 1, lineHeight: 1.45 },

  // Weekly chart (compact — leaves room for the 2×2 grid below to fit a page)
  chartFrame: {
    flexDirection: 'row', alignItems: 'flex-end',
    height: 32, borderBottomWidth: 0.6, borderBottomColor: C.line, marginBottom: 2,
  },
  chartBarSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', marginHorizontal: 6 },
  chartBar: { width: '100%', backgroundColor: C.accent },
  chartLabelRow: { flexDirection: 'row', marginBottom: 6 },
  chartLabelSlot: { flex: 1, alignItems: 'center', marginHorizontal: 6 },
  chartLabelTop: { fontSize: 8.5, fontWeight: 700, color: C.ink },
  chartLabelBot: { fontSize: 7.5, color: C.mid, marginTop: 1 },

  // Week panels (2×2 grid)
  weekCard: {
    borderWidth: 0.6, borderColor: C.line,
    paddingVertical: 10, paddingHorizontal: 12, marginBottom: 10,
  },
  weekHead: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 6 },
  weekNumber: { fontSize: 18, fontWeight: 700, color: C.accent, marginRight: 10 },
  weekTema: { fontSize: 12, fontWeight: 700, color: C.white, marginRight: 8 },
  weekDias: { fontSize: 8, color: C.mid, fontWeight: 600 },
  weekFrase: { fontSize: 9, color: C.mid, marginBottom: 8, lineHeight: 1.5 },

  entrega: { flexDirection: 'row', marginBottom: 4, alignItems: 'flex-start' },
  entregaDot: { width: 8, fontSize: 9, color: C.accent, fontWeight: 700, marginTop: 1 },
  entregaTitle: { flex: 1, fontSize: 9, fontWeight: 600, color: C.ink, lineHeight: 1.45 },
  entregaMeta: { fontSize: 8, color: C.mid, marginLeft: 4 },

  weekDestaque: {
    marginTop: 6, paddingVertical: 5, paddingHorizontal: 8,
    borderLeftWidth: 2, borderLeftColor: C.accent, backgroundColor: C.accentSoft,
  },
  weekDestaqueLabel: {
    fontSize: 7, fontWeight: 700, letterSpacing: 1.4, textTransform: 'uppercase',
    color: C.accentBright, marginBottom: 2,
  },
  weekDestaqueTitle: { fontSize: 9, fontWeight: 700, color: C.white, lineHeight: 1.4 },
  weekDestaqueDetalhe: { fontSize: 8.5, color: C.ink, marginTop: 2, lineHeight: 1.4 },

  weekKpiRow: {
    flexDirection: 'row', marginTop: 6, paddingTop: 6,
    borderTopWidth: 0.6, borderTopColor: C.line,
  },
  weekKpiLabel: { fontSize: 8, fontWeight: 700, color: C.accentBright, letterSpacing: 1, marginRight: 6 },
  weekKpiText: { fontSize: 9, color: C.ink, flex: 1, lineHeight: 1.45 },

  // Bottom totals row on Plano page
  totalsRow: {
    marginTop: 8, flexDirection: 'row',
    borderTopWidth: 0.6, borderTopColor: C.line, paddingTop: 10,
  },
  totalsCell: { flex: 1, marginRight: 12 },

  // Plano-de-30-dias placeholder (delivered on Dia 3 of Focus)
  planoDia3Hero: {
    marginTop: 40,
    paddingVertical: 36, paddingHorizontal: 32,
    borderWidth: 0.6, borderColor: C.line, backgroundColor: C.surface,
    borderLeftWidth: 3, borderLeftColor: C.accent,
  },
  planoDia3Eyebrow: {
    fontSize: 9, fontWeight: 700, letterSpacing: 2.4, textTransform: 'uppercase',
    color: C.accentBright, marginBottom: 12,
  },
  planoDia3Title: {
    fontSize: 22, fontWeight: 700, color: C.white, lineHeight: 1.25,
    marginBottom: 18,
  },
  planoDia3Body: {
    fontSize: 11, color: C.ink, lineHeight: 1.65, marginBottom: 10,
  },

  // Footer
  footer: {
    position: 'absolute', bottom: 22, left: 42, right: 42,
    flexDirection: 'row', borderTopWidth: 0.6, borderTopColor: C.line, paddingTop: 6,
  },
  footerL: { flex: 1, fontSize: 7.5, color: C.mid, letterSpacing: 1.4, textTransform: 'uppercase' },
  footerR: { fontSize: 7.5, color: C.mid, fontWeight: 600 },
});

// ── Helpers ─────────────────────────────────────────────────────────────
function cleanRefs(s: string | null | undefined): string {
  if (!s) return '';
  return s.replace(/\s*\[[a-z0-9-]+\]\s*/gi, ' ').replace(/\s{2,}/g, ' ').trim();
}

/** Split a string into paragraphs on `\n\n` (or more), stripping activity
 *  references and collapsing inline whitespace within each paragraph (but
 *  NOT across paragraph boundaries). Used by leitura_critica + proximo_passo
 *  so multi-paragraph reasoning renders as visually distinct paragraphs
 *  instead of a wall of text. */
function splitParagraphs(s: string | null | undefined): string[] {
  if (!s) return [];
  return s
    .split(/\n\s*\n+/)
    .map((p) =>
      p
        .replace(/\s*\[[a-z0-9-]+\]\s*/gi, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\s*\n\s*/g, ' ')
        .trim(),
    )
    .filter((p) => p.length > 0);
}

function padWeeks(semanas: SalusDiaOutput['semanas']): SalusDiaOutput['semanas'] {
  // Always render 4 weeks (1..4); model under-delivery is patched with stubs.
  const byNumero = new Map<number, SalusDiaOutput['semanas'][number]>();
  for (const w of semanas ?? []) byNumero.set(w.numero, w);
  const out: SalusDiaOutput['semanas'] = [];
  for (let i = 1; i <= 4; i++) {
    const existing = byNumero.get(i);
    if (existing) {
      out.push(existing);
    } else {
      out.push({
        numero: i as 1 | 2 | 3 | 4,
        tema: '—',
        dias: `Dias ${i * 7 - 6}-${i * 7}`,
        frase_tema: '',
        entregaveis: [],
        destaque: { titulo: '', detalhe: '' },
        kpi_semanal: '',
      });
    }
  }
  return out;
}

function PageHeader({ tag, empresa }: { tag: string; empresa: string }) {
  return (
    <View style={s.pageHeader} fixed>
      <Text style={s.pageHeaderTag}>{tag}</Text>
      <Text style={s.pageHeaderEmpresa}>{empresa.toUpperCase()}</Text>
    </View>
  );
}

function Footer({ empresa, dia }: { empresa: string; dia: number }) {
  return (
    <View style={s.footer} fixed>
      <Text style={s.footerL}>Pulso · Dia {dia} · {empresa}</Text>
      <Text
        style={s.footerR}
        render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
      />
    </View>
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

// ── Per-block activity recap renderers ────────────────────────────────
// "gap -40pp vs 60%" style footnotes (Tríade do Tempo) are dropped — they
// repeat the % already shown and read as clutter under the value. Descriptive
// notas (e.g. Quadrante do Dono's role glosses) are kept. Belt-and-suspenders
// with the prompt change so already-generated docs render clean too.
const isGapNota = (nota: string | null | undefined): boolean =>
  !!nota && /^gap\s+[-+]?\d+\s*pp\b/i.test(nota.trim());

function NumerosBlock({ itens }: { itens: Extract<ActivityRecapBlock, { kind: 'numeros' }>['itens'] }) {
  return (
    <View style={s.numerosRow} wrap={false}>
      {itens.map((it, i) => {
        const farol = it.cor ? RECAP_FAROL[it.cor] : null;
        const cellStyle = farol
          ? [s.numerosCell, { backgroundColor: farol.bg, borderLeftColor: farol.bar }]
          : s.numerosCell;
        const valueStyle = farol ? [s.numerosValue, { color: farol.ink }] : s.numerosValue;
        const showNota = it.nota && !isGapNota(it.nota);
        return (
          <View key={i} style={cellStyle} wrap={false}>
            <Text style={s.numerosLabel}>{it.label}</Text>
            <Text style={valueStyle}>{it.valor}</Text>
            {showNota ? <Text style={s.numerosNota}>{it.nota}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

function QuadrantesBlock({ itens }: { itens: Extract<ActivityRecapBlock, { kind: 'quadrantes' }>['itens'] }) {
  const cellStyle = itens.length === 3 ? s.quadCell3 : s.quadCell2;
  return (
    <View style={s.quadGrid} wrap={false}>
      {itens.map((q, i) => (
        <View key={i} style={cellStyle} wrap={false}>
          <Text style={s.quadRotulo}>{q.rotulo}</Text>
          {q.subtitulo ? <Text style={s.quadSubtitulo}>{q.subtitulo}</Text> : null}
          {q.itens.length === 0 ? (
            <Text style={s.quadEmpty}>(nenhum item)</Text>
          ) : (
            q.itens.map((line, li) => (
              <Text key={li} style={s.quadItem}>• {cleanRefs(line)}</Text>
            ))
          )}
        </View>
      ))}
    </View>
  );
}

function TabelaBlock({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <View wrap={false}>
      <View style={[s.tabelaRow, s.tabelaHead]}>
        {headers.map((h, i) => (
          <Text key={i} style={[s.tabelaCell, s.tabelaHeadCell]}>{h}</Text>
        ))}
      </View>
      {rows.map((row, ri) => (
        <View key={ri} style={[s.tabelaRow, s.tabelaBodyRow]} wrap={false}>
          {row.map((cell, ci) => (
            <Text key={ci} style={s.tabelaCell}>{cleanRefs(cell)}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function ListaBlock({ itens }: { itens: Extract<ActivityRecapBlock, { kind: 'lista' }>['itens'] }) {
  // wrap={false} keeps the whole (short, ≤5–9 item) list together: when it
  // doesn't fit in the page-bottom remnant, react-pdf relocates it to the next
  // page as a unit instead of cramming the flex rows on top of each other —
  // the overlap that hit "Time Blocking — Sua Semana em 5 Blocos".
  return (
    <View wrap={false}>
      {itens.map((it, i) => (
        <View key={i} style={s.listaItem} wrap={false}>
          <Text style={s.listaBullet}>{i + 1}.</Text>
          <View style={s.listaContent}>
            <Text style={s.listaTitle}>{cleanRefs(it.titulo)}</Text>
            {it.detalhe ? <Text style={s.listaDetalhe}>{cleanRefs(it.detalhe)}</Text> : null}
            {it.ref ? <Text style={s.listaRef}>{it.ref}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

function CadeiaBlock({ passos, causa_raiz }: { passos: string[]; causa_raiz: string }) {
  return (
    <View wrap={false}>
      {passos.map((p, i) => (
        <View key={i} style={s.cadeiaStep} wrap={false}>
          <Text style={s.cadeiaIndex}>{i + 1}</Text>
          <Text style={s.cadeiaText}>{cleanRefs(p)}</Text>
        </View>
      ))}
      <View style={s.cadeiaRoot}>
        <Text style={s.cadeiaRootLabel}>Causa raiz</Text>
        <Text style={s.cadeiaRootText}>{cleanRefs(causa_raiz)}</Text>
      </View>
    </View>
  );
}

/** Splits a string on `**...**` markers and returns alternating segments.
 *  Used inside DestaqueBlock so AI-composed quotes can highlight the
 *  student's verbatim contributions within a template scaffold. */
function parseBoldSegments(text: string): Array<{ text: string; bold: boolean }> {
  const out: Array<{ text: string; bold: boolean }> = [];
  const re = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > lastIndex) {
      out.push({ text: text.slice(lastIndex, m.index), bold: false });
    }
    out.push({ text: m[1], bold: true });
    lastIndex = re.lastIndex;
  }
  if (lastIndex < text.length) {
    out.push({ text: text.slice(lastIndex), bold: false });
  }
  return out.length > 0 ? out : [{ text, bold: false }];
}

/** A <Text> paragraph that renders **bold** markdown markers as bold spans.
 *  Used by leitura_critica + proximo_passo so the LLM can highlight the
 *  most important insights inside the prose. */
function BoldParagraph({
  text,
  style,
}: {
  text: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  style?: any;
}) {
  const segments = parseBoldSegments(text);
  return (
    <Text style={style}>
      {segments.map((seg, i) =>
        seg.bold ? (
          <Text key={i} style={{ fontWeight: 700 }}>{seg.text}</Text>
        ) : (
          <Text key={i}>{seg.text}</Text>
        ),
      )}
    </Text>
  );
}

function DestaqueBlock({
  texto,
  autor,
  contexto,
}: {
  texto: string;
  autor?: 'aluno' | 'composto';
  contexto?: string;
}) {
  // Skip cleanRefs here: it collapses `\n\n` to a single space, which would
  // destroy the multi-line JTBD template (Quando … / eu quero … / para que …).
  const segments = parseBoldSegments(texto);
  return (
    <View style={s.destaqueBox} wrap={false}>
      {contexto ? <Text style={s.destaqueContexto}>{contexto}</Text> : null}
      <Text style={s.destaqueTexto}>
        {segments.map((seg, i) =>
          seg.bold ? (
            <Text key={i} style={{ fontWeight: 700 }}>{seg.text}</Text>
          ) : (
            <Text key={i}>{seg.text}</Text>
          ),
        )}
      </Text>
      {autor ? (
        <Text style={s.destaqueAutor}>
          {autor === 'aluno' ? 'verbatim do aluno' : 'composto a partir das respostas'}
        </Text>
      ) : null}
    </View>
  );
}

function ComparacaoBlock({
  antes,
  depois,
  gap,
}: {
  antes: { rotulo: string; valor: string };
  depois: { rotulo: string; valor: string };
  gap?: string;
}) {
  return (
    <View wrap={false}>
      <View style={s.compRow}>
        <View style={s.compCell} wrap={false}>
          <Text style={s.compRotulo}>{antes.rotulo}</Text>
          <Text style={s.compValor}>{cleanRefs(antes.valor)}</Text>
        </View>
        <View style={s.compCell} wrap={false}>
          <Text style={s.compRotulo}>{depois.rotulo}</Text>
          <Text style={s.compValor}>{cleanRefs(depois.valor)}</Text>
        </View>
      </View>
      {gap ? <Text style={s.compGap}>{cleanRefs(gap)}</Text> : null}
    </View>
  );
}

function RecapBlock({ block }: { block: ActivityRecapBlock }) {
  switch (block.kind) {
    case 'numeros':    return <View style={s.recapBlock}><NumerosBlock itens={block.itens} /></View>;
    case 'quadrantes': return <View style={s.recapBlock}><QuadrantesBlock itens={block.itens} /></View>;
    case 'tabela':     return <View style={s.recapBlock}><TabelaBlock headers={block.headers} rows={block.rows} /></View>;
    case 'lista':      return <View style={s.recapBlock}><ListaBlock itens={block.itens} /></View>;
    case 'cadeia':     return <View style={s.recapBlock}><CadeiaBlock passos={block.passos} causa_raiz={block.causa_raiz} /></View>;
    case 'destaque':   return <View style={s.recapBlock}><DestaqueBlock texto={block.texto} autor={block.autor} contexto={block.contexto} /></View>;
    case 'comparacao': return <View style={s.recapBlock}><ComparacaoBlock antes={block.antes} depois={block.depois} gap={block.gap} /></View>;
    case 'prose':      return <View style={s.recapBlock}><Text style={s.ativBody}>{cleanRefs(block.texto)}</Text></View>;
    default:           return null;
  }
}

function ActivityRecap({ a }: { a: SalusOutputAtividade }) {
  const hasStructured =
    Boolean(a.headline) ||
    (Array.isArray(a.blocks) && a.blocks.length > 0) ||
    Boolean(a.leitura_critica) ||
    Boolean(a.proximo_passo);

  if (!hasStructured) {
    // Legacy single-paragraph fallback (Day 3 + old saved rows).
    return (
      <View style={s.ativWrap}>
        <Text style={s.ativTitle}>{a.titulo}</Text>
        <Text style={s.ativBody}>{cleanRefs(a.output_text ?? '')}</Text>
      </View>
    );
  }

  return (
    <View style={s.ativWrap}>
      <Text style={s.ativTitle}>{a.titulo}</Text>
      {a.headline ? <Text style={s.ativHeadline}>{cleanRefs(a.headline)}</Text> : null}
      {(a.blocks ?? []).map((b, i) => <RecapBlock key={i} block={b} />)}
      {a.leitura_critica ? (
        <View style={s.recapMicroBox} wrap={false}>
          <Text style={s.recapMicroLabel}>Leitura crítica</Text>
          {splitParagraphs(a.leitura_critica).map((p, i) => (
            <BoldParagraph
              key={i}
              text={p}
              style={[s.recapMicroText, i > 0 ? { marginTop: 6 } : null]}
            />
          ))}
        </View>
      ) : null}
      {a.proximo_passo ? (
        <View style={s.recapMicroBox} wrap={false}>
          <Text style={s.recapMicroLabel}>Próximo passo</Text>
          {splitParagraphs(a.proximo_passo).map((p, i) => (
            <BoldParagraph
              key={i}
              text={p}
              style={[s.recapMicroText, i > 0 ? { marginTop: 6 } : null]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ── Main ────────────────────────────────────────────────────────────────
/**
 * Pulso consolidated per-day document — visual language ported from
 * MaestroPlanejamentoPdf (subtle outlines, numbered priority cards, weekly
 * bar chart + 2×2 grid), tinted with Pulso's green palette.
 */
export function DayOutputPdf({ data }: { data: SalusDiaOutput }) {
  const empresa = data.empresa?.nome || 'Empresa';
  const empresario = data.empresa?.empresario || '';
  const segmento = data.empresa?.segmento || '';
  const headerTag = `SALUS · DIA ${data.dia.numero}`;
  const semanas = padWeeks(data.semanas);
  const maxHoras = Math.max(
    1,
    ...semanas.map((w) => (w.entregaveis ?? []).reduce((a, e) => a + (e.horas ?? 0), 0)),
  );
  const totalHoras = semanas.reduce(
    (sum, w) => sum + (w.entregaveis ?? []).reduce((a, e) => a + (e.horas ?? 0), 0),
    0,
  );
  const totalEntregaveis = semanas.reduce((n, w) => n + (w.entregaveis?.length ?? 0), 0);

  // Build a TOC with a rough page mapping — first inner page is 2.
  const blocoCount = data.blocos.length;
  const pageMap = {
    cover: 1,
    resumo: 2,
    blocos: 3,                              // first bloco
    validacaoGaps: 3 + blocoCount,
    plano: 4 + blocoCount,
  };

  return (
    <Document title={`Pulso · Dia ${data.dia.numero} — ${empresa}`}>
      {/* ───────── Cover ───────── */}
      <Page size={A4} style={s.cover} wrap={false}>
        <View style={s.coverBand}>
          <Image src={salusLogo} style={s.salusLogo} />
          <Text style={s.coverEyebrow}>{headerTag}</Text>
          <Text style={s.coverTitle}>{data.dia.titulo}</Text>
          <Text style={s.coverSub}>
            Documento consolidado do dia, síntese dos blocos e validação crítica. O Plano de 30 dias
            será entregue no Dia 3 do Focus.
          </Text>
        </View>
        <View style={s.coverBody}>
          <Text style={s.coverEmpresa}>{empresa}</Text>
          <Text style={s.coverEmpresario}>
            {empresario || '-'}
            {segmento ? ` · ${segmento}` : ''}
          </Text>

          <View style={s.coverSummaryRow}>
            <View style={s.coverSummaryCell}>
              <Text style={s.coverSummaryLabel}>Blocos</Text>
              <Text style={s.coverSummaryValue}>{blocoCount}</Text>
            </View>
            <View style={[s.coverSummaryCell, { marginRight: 0 }]}>
              <Text style={s.coverSummaryLabel}>Atividades</Text>
              <Text style={s.coverSummaryValue}>
                {data.blocos.reduce((sum, b) => sum + (b.atividades?.length ?? 0), 0)}
              </Text>
            </View>
          </View>

          {data.empresa.dores ? (
            <View style={[s.highlight, { marginTop: 24 }]}>
              <Text style={s.highlightLabel}>Dores principais</Text>
              <Text style={s.highlightText}>{cleanRefs(data.empresa.dores)}</Text>
            </View>
          ) : null}

          <View style={s.tocBlock}>
            <Text style={s.coverSectionLabel}>Sumário</Text>
            {[
              { n: '01', title: 'Resumo do dia',           sub: 'Síntese do arco e do que foi produzido', page: pageMap.resumo },
              { n: '02', title: 'Blocos do dia',           sub: `${blocoCount} blocos, atividades por bloco`, page: pageMap.blocos },
              { n: '03', title: 'Validação crítica & Gaps', sub: 'Coerência transversal · pontos abertos', page: pageMap.validacaoGaps },
              { n: '04', title: 'Plano de 30 dias',         sub: 'Será entregue no Dia 3 do Focus',         page: pageMap.plano },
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

      {/* ───────── 01 · Resumo do dia ───────── */}
      <Page size={A4} style={s.page} wrap>
        <PageHeader tag="01 · Resumo do dia" empresa={empresa} />
        <PageTitle title="Resumo do dia" subtitle="Síntese editorial do arco de hoje." />
        {data.resumo.split(/\n\n+/).map((p, i) => (
          <Text key={i} style={s.paragraph}>{cleanRefs(p)}</Text>
        ))}
        <Footer empresa={empresa} dia={data.dia.numero} />
      </Page>

      {/* ───────── 02 · Blocos (uma página por bloco; pode quebrar quando o
                bloco contém atividades grandes — react-pdf flui View
                automaticamente entre páginas) ───────── */}
      {data.blocos.map((b) => (
        <Page key={b.bloco_id} size={A4} style={s.page} wrap>
          <PageHeader tag={`02 · Bloco ${b.bloco_id}`} empresa={empresa} />
          <PageTitle title={b.titulo} subtitle={b.resumo_curto ? cleanRefs(b.resumo_curto) : undefined} />
          {(b.atividades ?? []).map((a, ai) => (
            <View key={`${a.activity_key}-${ai}`}>
              <ActivityRecap a={a} />
              {ai < (b.atividades ?? []).length - 1 ? (
                <View style={s.ativDivider} />
              ) : null}
            </View>
          ))}
          <Footer empresa={empresa} dia={data.dia.numero} />
        </Page>
      ))}

      {/* ───────── 03 · Validação + Gaps ───────── */}
      <Page size={A4} style={s.page} wrap>
        <PageHeader tag="03 · Validação & Gaps" empresa={empresa} />
        <PageTitle title="Validação crítica e gaps" subtitle="Coerência transversal entre os blocos e o que ainda está aberto." />

        {data.validacao ? (
          <>
            <Text style={s.coverSectionLabel}>Validação crítica</Text>
            {data.validacao.split(/\n\n+/).map((p, i) => (
              <Text key={i} style={s.paragraph}>{cleanRefs(p)}</Text>
            ))}
          </>
        ) : null}

        {data.gaps && data.gaps.length > 0 ? (
          <View style={{ marginTop: 14 }}>
            <Text style={s.coverSectionLabel}>Gaps a endereçar</Text>
            {data.gaps.map((g, i) => (
              <View key={i} style={s.highlight} wrap={false}>
                <Text style={s.highlightLabel}>Gap {String(i + 1).padStart(2, '0')}</Text>
                <Text style={s.highlightText}>{cleanRefs(g)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <Footer empresa={empresa} dia={data.dia.numero} />
      </Page>

      {/* ───────── 04 · Plano de 30 dias (placeholder — entregue no Dia 3 do Focus) ───────── */}
      <Page size={A4} style={s.page} wrap>
        <PageHeader tag="04 · Plano de 30 dias" empresa={empresa} />
        <PageTitle title="Plano de 30 dias" subtitle="Em construção." />

        <View style={s.planoDia3Hero}>
          <Text style={s.planoDia3Eyebrow}>Próximo capítulo</Text>
          <Text style={s.planoDia3Title}>
            Seu Plano de 30 dias será entregue no Dia 3 do Focus.
          </Text>
          <Text style={s.planoDia3Body}>
            Durante o Dia 1 você gerou o material bruto: diagnóstico, prioridades dos blocos e
            síntese. No Dia 2 vamos aprofundar finanças, vendas e mecanismos comerciais; e no
            Dia 3 fechamos com Cultura, Pessoas e o Plano de 30 dias dividido em 4 semanas
            integrado a todos os blocos do programa.
          </Text>
          <Text style={s.planoDia3Body}>
            Até lá, leve este documento ao seu time como ponto de partida e use as conversas
            urgentes mapeadas em Liderança como agenda da próxima semana.
          </Text>
        </View>

        <Footer empresa={empresa} dia={data.dia.numero} />
      </Page>
    </Document>
  );
}
