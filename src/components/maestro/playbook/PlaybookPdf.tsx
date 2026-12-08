import { Buffer } from 'buffer';
if (!globalThis.Buffer) globalThis.Buffer = Buffer;

import { Document, Font, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import maestroLogo from '@/assets/maestro-product-logo.png';
import type { PlaybookCapitulo, PlaybookOutput } from '@/integrations/supabase/maestro-types';
import { C } from './playbook-tokens';
import { activityRenderers } from './activity-renderers';
import { RichText } from './activity-renderers/rich-text';

// ── Font registration (browser via /fonts URL, Node via filesystem) ────────
const isBrowser = typeof window !== 'undefined';
const fontPath = (file: string): string => {
  if (isBrowser) return `/fonts/${file}`;
  // In Node CLI runs, resolve absolute path against project root.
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
// Symbols fallback. Sora's cmap doesn't cover the geometric / warning
// glyphs the activity renderers use (⚠ ✓ ✖ ▸ ▲ ▣ ◆ ◇). Without a
// secondary family, fontkit emits the codepoint's low byte and the PDF
// shows wrong characters (▣ U+25A3 → 163 → £, ◆ U+25C6 → 198 → Æ).
// fontFamily: ['Sora', 'Symbols'] lets react-pdf substitute per codepoint.
// Noto Sans Symbols 2 covers our entire glyph set; if a new glyph is
// added that's missing from it, scripts/_render-symbols-test.tsx is the
// quickest way to verify coverage.
Font.register({
  family: 'Symbols',
  src: fontPath('NotoSansSymbols2-Regular.ttf'),
});
Font.registerHyphenationCallback((word: string) => [word]);

// Tokens live in playbook-tokens.ts so per-activity renderers share them.

const A4: [number, number] = [595.28, 841.89];

const s = StyleSheet.create({
  page: {
    fontFamily: ['Sora', 'Symbols'],
    backgroundColor: C.pageBg,
    paddingTop: 28,
    // 48pt reserves room for the absolute-positioned <PageFooter> (height
    // ~16pt + bottom: 16pt offset = ~32pt occupied) so body content never
    // collides with the overlay footer.
    paddingBottom: 48,
    paddingHorizontal: 44,
    fontSize: 10,
    color: C.ink,
    lineHeight: 1.5,
  },

  // Cover
  cover: {
    fontFamily: ['Sora', 'Symbols'],
    backgroundColor: C.pageBg,
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 0,
    color: C.ink,
  },
  coverBand: {
    backgroundColor: C.pageBg,
    paddingTop: 60,
    paddingBottom: 96,
    paddingHorizontal: 48,
  },
  coverLogo: {
    width: 150,
    height: 33,        // 150 / (4000/879) ≈ 33
    marginBottom: 36,
  },
  coverEyebrow: {
    color: C.red,
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginBottom: 14,
  },
  coverTitleRule: {
    height: 3,
    backgroundColor: C.red,
    width: 44,
    marginBottom: 18,
  },
  coverTitle: {
    color: C.white,
    fontSize: 44,
    fontWeight: 700,
    lineHeight: 1.05,
    marginBottom: 14,
  },
  coverSub: {
    color: C.ink,
    fontSize: 14,
    fontWeight: 400,
    opacity: 0.86,
    lineHeight: 1.45,
  },
  coverBody: {
    paddingTop: 44,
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
  coverEmpresa: {
    fontSize: 24,
    fontWeight: 700,
    color: C.white,
    marginBottom: 4,
  },
  coverEmpresario: {
    fontSize: 12,
    color: C.mid,
    fontWeight: 600,
  },
  coverSummaryRow: { flexDirection: 'row', marginTop: 32 },
  coverSummaryCell: {
    flex: 1,
    paddingTop: 10,
    marginRight: 12,
  },
  coverSummaryCellTopRule: {
    height: 2,
    backgroundColor: C.red,
    marginBottom: 8,
    width: '100%',
  },
  coverSummaryLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: C.mid,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  coverSummaryValue: { fontSize: 18, fontWeight: 700, color: C.white },
  coverWordmark: {
    marginTop: 36,
    paddingTop: 14,
    borderTopWidth: 0.6,
    borderTopColor: C.line,
    fontSize: 8,
    color: C.mid,
    letterSpacing: 2,
    textTransform: 'uppercase',
    fontWeight: 600,
  },

  // Inner pages. The header is rendered as a <View fixed>, which means it
  // re-renders on every wrapped page. Borders inside fixed views are the
  // path that triggers pdfkit's "unsupported number" crash on overflow, so
  // we use a sibling colored bar instead of borderBottom.
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 8,
  },
  pageHeaderRule: {
    height: 0.6,
    backgroundColor: C.line,
    marginBottom: 14,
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
    color: C.white,
    marginBottom: 2,
  },
  pageSubtitle: { fontSize: 10, color: C.mid, marginBottom: 12 },
  sectionDivider: {
    height: 2,
    backgroundColor: C.red,
    width: 28,
    marginTop: 4,
    marginBottom: 12,
  },
  paragraph: { fontSize: 10, color: C.ink, marginBottom: 8, lineHeight: 1.55 },

  // Snapshot page
  snapshotIntro: {
    fontSize: 10,
    color: C.mid,
    marginBottom: 18,
    lineHeight: 1.55,
  },
  snapshotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 20,
  },
  snapshotTile: {
    width: '50%',
    paddingRight: 12,
    paddingBottom: 14,
  },
  snapshotTileInner: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  snapshotTileAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  snapshotTileBody: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  snapshotTileLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: C.mid,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  snapshotTileValue: {
    fontSize: 12,
    fontWeight: 600,
    color: C.ink,
    lineHeight: 1.3,
  },
  snapshotCalloutRow: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  snapshotCallout: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: C.redSoft,
    marginRight: 10,
  },
  snapshotCalloutAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  snapshotCalloutInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  snapshotCalloutLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: C.red,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  snapshotCalloutText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  snapshotLinks: {
    fontSize: 9,
    color: C.mid,
    marginTop: 4,
  },

  // Índice (TOC)
  tocChapter: {
    marginBottom: 18,
  },
  tocChapterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  tocChapterPill: {
    backgroundColor: C.red,
    color: C.white,
    fontSize: 8,
    fontWeight: 700,
    paddingHorizontal: 7,
    paddingVertical: 2,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginRight: 10,
  },
  tocChapterTitle: {
    fontSize: 12,
    fontWeight: 700,
    color: C.ink,
    flex: 1,
  },
  tocChapterCount: {
    fontSize: 8,
    color: C.mid,
    fontWeight: 600,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  tocRow: {
    flexDirection: 'row',
    paddingVertical: 3,
    paddingLeft: 10,
  },
  tocNumber: {
    width: 26,
    fontSize: 9,
    color: C.mid,
    fontWeight: 600,
  },
  tocLabel: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
  },

  // Chapter cover page
  chapterCover: {
    fontFamily: ['Sora', 'Symbols'],
    backgroundColor: C.pageBg,
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 0,
    color: C.ink,
  },
  chapterBand: {
    backgroundColor: C.pageBg,
    paddingTop: 56,
    paddingBottom: 64,
    paddingHorizontal: 48,
  },
  chapterLogo: {
    width: 110,
    height: 24,        // 110 / (4000/879) ≈ 24
    marginBottom: 28,
  },
  chapterEyebrow: {
    color: C.red,
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: 4,
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  chapterTitleRule: {
    height: 3,
    backgroundColor: C.red,
    width: 44,
    marginBottom: 14,
  },
  chapterTitle: {
    color: C.white,
    fontSize: 38,
    fontWeight: 700,
    lineHeight: 1.05,
  },
  chapterBody: {
    paddingTop: 26,
    paddingHorizontal: 48,
    paddingBottom: 36,
  },
  chapterResumoLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: C.red,
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  chapterResumo: {
    fontSize: 11,
    color: C.ink,
    lineHeight: 1.5,
    marginBottom: 14,
  },
  chapterListLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: C.mid,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  chapterListGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chapterListItem: {
    width: '50%',
    paddingRight: 12,
  },
  chapterListRow: {
    flexDirection: 'row',
    paddingVertical: 1.5,
  },
  chapterListNumber: {
    width: 22,
    fontSize: 9,
    color: C.red,
    fontWeight: 700,
  },
  chapterListLabelText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.35,
  },

  // Bloco section. Each bloco gets its own <Page>. flexGrow:1 used to push
  // the footer to the page bottom for short blocos — but it left huge dead
  // space inside the bloco between content and footer, and it also caused
  // orphan empty continuation pages when wrap={false} cards didn't fit.
  // Letting the bloco shrink to content keeps the layout dense; the empty
  // tail of the page below the footer is the same total whitespace, just
  // visually cleaner (a margin) instead of an awkward interior gap.
  bloco: {
    // no flexGrow — see comment above
  },
  blocoEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 3,
  },
  blocoTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: C.white,
    marginBottom: 2,
  },
  blocoTitleRule: {
    height: 2,
    backgroundColor: C.red,
    width: 28,
    marginBottom: 8,
  },
  // Sits at the top of the wrap={false} sticky-bottom group (recap +
  // como_usar). Doubles as a section divider when the group sits at the
  // end of page 1 right after the activity content, AND as a context
  // marker when minPresenceAhead pushes the group to a fresh page alone.
  blocoCloseEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 12,
    marginBottom: 6,
  },

  // Field labels — quieter, used for "O que é" plain paragraph section.
  blocoFieldLabel: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 3,
    marginTop: 4,
  },
  blocoFieldText: {
    fontSize: 10,
    color: C.ink,
    lineHeight: 1.55,
  },

  // "Sua resposta" — the dense Ctrl+P print of the actual submission.
  // Lives directly on the page background, no surface, so it can run long.
  blocoAnswerLabel: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginTop: 8,
    marginBottom: 4,
  },
  blocoAnswerEmpty: {
    fontSize: 10,
    color: C.mid,
  },

  // Recap callout — neutral dark surface with red accent. The AI's
  // narrative consolidation of what the student produced.
  blocoRecapBox: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 8,
  },
  blocoRecapAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  blocoRecapInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  blocoRecapLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  blocoRecapText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },

  // Action callout — deep red surface, bright red accent. Signals "do this".
  blocoActionBox: {
    flexDirection: 'row',
    backgroundColor: C.redSoft,
    marginTop: 6,
  },
  blocoActionAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  blocoActionInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  blocoActionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  blocoActionText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },

  // Footer is absolute-positioned and rendered inside <View fixed> so it
  // anchors to the bottom of every Page (including wrap continuations) and
  // doesn't take flow space. The earlier inline-footer workaround was added
  // when a single Page wrapped 40 blocos and pdfkit's translate math
  // misbehaved (commit 9be35cb); the current one-Page-per-bloco architecture
  // (max ~3 wrap continuations) doesn't reproduce that. Keeping it inline
  // was causing phantom continuation pages — when the bloco's
  // wrap={false}+minPresenceAhead sticky-footer block fit tightly on a page,
  // the inline footer below it pushed total flow past the page boundary,
  // generating an empty continuation with just the fixed PageHeader.
  footerWrap: {
    position: 'absolute',
    bottom: 16,
    left: 44,                    // matches s.page.paddingHorizontal
    right: 44,
  },
  footerRule: {
    height: 0.6,
    backgroundColor: C.line,
    marginBottom: 4,
  },
  footerRow: {
    flexDirection: 'row',
  },
  footerL: { flex: 1, fontSize: 8, color: C.mid },
  footerR: { fontSize: 8, color: C.mid, fontWeight: 600 },
});

// ── Helpers ────────────────────────────────────────────────────────────────
function PageHeader({ tag, empresa }: { tag: string; empresa: string }) {
  return (
    <View fixed>
      <View style={s.pageHeader}>
        <Text style={s.pageHeaderTag}>{tag}</Text>
        <Text style={s.pageHeaderEmpresa}>{empresa.toUpperCase()}</Text>
      </View>
      <View style={s.pageHeaderRule} />
    </View>
  );
}

function PageFooter({ empresa, manual }: { empresa: string; manual?: number }) {
  const left = manual
    ? `Playbook · Manual ${manual} · ${empresa}`
    : `Playbook · Consolidação Manuais 1–3 · ${empresa}`;
  return (
    <View fixed style={s.footerWrap}>
      <View style={s.footerRule} />
      <View style={s.footerRow}>
        <Text style={s.footerL}>{left}</Text>
        <Text
          style={s.footerR}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
        />
      </View>
    </View>
  );
}

function Paragraphs({ text }: { text: string }) {
  if (!text) return null;
  const blocks = text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      {blocks.map((p, i) => (
        <RichText key={i} text={p} style={s.paragraph} />
      ))}
    </>
  );
}

// Renders the AI's free-text recap. Preserves single line breaks (so
// "- " bulleted lists from the AI keep their visual structure) and treats
// double line breaks as paragraph splits.
function BuiltText({ text }: { text: string }) {
  if (!text || !text.trim()) {
    return <Text style={s.blocoRecapText}>(sem submissão registrada)</Text>;
  }
  const blocks = text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      {blocks.map((block, i) => (
        <RichText
          key={i}
          text={block}
          style={[s.blocoRecapText, i > 0 ? { marginTop: 6 } : null]}
        />
      ))}
    </>
  );
}

function totalBlocos(capitulos: PlaybookCapitulo[]): number {
  return capitulos.reduce((acc, c) => acc + (c.blocos?.length ?? 0), 0);
}

function hasSnapshotContent(empresa: PlaybookOutput['empresa']): boolean {
  return Boolean(
    empresa?.segmento ||
      empresa?.produto ||
      empresa?.anos_mercado ||
      empresa?.funcionarios ||
      empresa?.dores ||
      empresa?.expectativas ||
      empresa?.website ||
      empresa?.instagram,
  );
}

function SnapshotTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.snapshotTile} wrap={false}>
      <View style={s.snapshotTileInner}>
        <View style={s.snapshotTileAccent} />
        <View style={s.snapshotTileBody}>
          <Text style={s.snapshotTileLabel}>{label}</Text>
          <Text style={s.snapshotTileValue}>{value}</Text>
        </View>
      </View>
    </View>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────
export function PlaybookPdf({ data }: { data: PlaybookOutput }) {
  const empresaObj = data.empresa ?? { nome: '', segmento: '', empresario: '' };
  const empresa = empresaObj.nome || 'Empresa';
  const empresario = empresaObj.empresario || '';
  const segmento = empresaObj.segmento || '';
  const capitulos = (data.capitulos ?? []) as PlaybookCapitulo[];
  const blocoCount = totalBlocos(capitulos);
  const showSnapshot = hasSnapshotContent(empresaObj);
  const submissions = data.submissions ?? {};

  return (
    <Document>
      {/* ── 1) Cover ───────────────────────────────────────────────────── */}
      <Page size={A4} style={s.cover}>
        <View style={s.coverBand}>
          <Image src={maestroLogo} style={s.coverLogo} />
          <Text style={s.coverEyebrow}>Programa Maestro · BRLTURBO</Text>
          <View style={s.coverTitleRule} />
          <Text style={s.coverTitle}>Playbook</Text>
          <Text style={s.coverSub}>
            Tudo o que você construiu nos Manuais 1 a 3, consolidado em um único documento.
          </Text>
        </View>
        <View style={s.coverBody}>
          <Text style={s.coverSectionLabel}>Empresa</Text>
          <Text style={s.coverEmpresa}>{empresa}</Text>
          {empresario ? <Text style={s.coverEmpresario}>{empresario}</Text> : null}
          {segmento ? (
            <Text style={[s.coverEmpresario, { marginTop: 2 }]}>{segmento}</Text>
          ) : null}

          <View style={s.coverSummaryRow}>
            <View style={s.coverSummaryCell}>
              <View style={s.coverSummaryCellTopRule} />
              <Text style={s.coverSummaryLabel}>Capítulos</Text>
              <Text style={s.coverSummaryValue}>{capitulos.length}</Text>
            </View>
            <View style={s.coverSummaryCell}>
              <View style={s.coverSummaryCellTopRule} />
              <Text style={s.coverSummaryLabel}>Artefatos</Text>
              <Text style={s.coverSummaryValue}>{blocoCount}</Text>
            </View>
            <View style={[s.coverSummaryCell, { marginRight: 0 }]}>
              <View style={s.coverSummaryCellTopRule} />
              <Text style={s.coverSummaryLabel}>Manuais</Text>
              <Text style={s.coverSummaryValue}>1 – 4</Text>
            </View>
          </View>

          <Text style={s.coverWordmark}>
            Maestro · Capstone · Branding · Marketing · Vendas
          </Text>
        </View>
      </Page>

      {/* ── 2) Snapshot da empresa (only if any soft field present) ───── */}
      {showSnapshot ? (
        <Page size={A4} style={s.page}>
          <PageHeader tag="Snapshot" empresa={empresa} />
          <Text style={s.pageTitle}>Sua empresa em uma página</Text>
          <View style={s.sectionDivider} />
          <Text style={s.snapshotIntro}>
            O Maestro montou este Playbook a partir do contexto da {empresa}. Os
            blocos a seguir foram interpretados à luz desses dados.
          </Text>

          <View style={s.snapshotGrid}>
            {segmento ? <SnapshotTile label="Segmento" value={segmento} /> : null}
            {empresaObj.produto ? (
              <SnapshotTile label="Produto principal" value={empresaObj.produto} />
            ) : null}
            {empresaObj.anos_mercado !== undefined ? (
              <SnapshotTile
                label="Anos de mercado"
                value={String(empresaObj.anos_mercado)}
              />
            ) : null}
            {empresaObj.funcionarios !== undefined ? (
              <SnapshotTile
                label="Funcionários"
                value={String(empresaObj.funcionarios)}
              />
            ) : null}
          </View>

          {(empresaObj.dores || empresaObj.expectativas) ? (
            <View style={s.snapshotCalloutRow}>
              {empresaObj.dores ? (
                <View
                  wrap={false}
                  style={[
                    s.snapshotCallout,
                    !empresaObj.expectativas ? { marginRight: 0 } : null,
                  ]}
                >
                  <View style={s.snapshotCalloutAccent} />
                  <View style={s.snapshotCalloutInner}>
                    <Text style={s.snapshotCalloutLabel}>Dores principais</Text>
                    <Text style={s.snapshotCalloutText}>{empresaObj.dores}</Text>
                  </View>
                </View>
              ) : null}
              {empresaObj.expectativas ? (
                <View wrap={false} style={[s.snapshotCallout, { marginRight: 0 }]}>
                  <View style={s.snapshotCalloutAccent} />
                  <View style={s.snapshotCalloutInner}>
                    <Text style={s.snapshotCalloutLabel}>
                      Expectativas com o Maestro
                    </Text>
                    <Text style={s.snapshotCalloutText}>{empresaObj.expectativas}</Text>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {(empresaObj.website || empresaObj.instagram) ? (
            <Text style={s.snapshotLinks}>
              {[
                empresaObj.website ? `Site: ${empresaObj.website}` : null,
                empresaObj.instagram ? `Instagram: ${empresaObj.instagram}` : null,
              ]
                .filter(Boolean)
                .join('   ·   ')}
            </Text>
          ) : null}

          <PageFooter empresa={empresa} />
        </Page>
      ) : null}

      {/* ── 3) Introdução ──────────────────────────────────────────────── */}
      <Page size={A4} style={s.page}>
        <PageHeader tag="Introdução" empresa={empresa} />
        <Text style={s.pageTitle}>Sobre este Playbook</Text>
        <View style={s.sectionDivider} />
        <Paragraphs text={data.introducao || ''} />
        <PageFooter empresa={empresa} />
      </Page>

      {/* ── 4) Índice ─────────────────────────────────────────────────── */}
      {capitulos.length > 0 ? (
        <Page size={A4} style={s.page}>
          <PageHeader tag="Índice" empresa={empresa} />
          <Text style={s.pageTitle}>Índice</Text>
          <View style={s.sectionDivider} />
          {capitulos.map((cap) => {
            const blocos = cap.blocos ?? [];
            return (
              <View key={cap.manual} style={s.tocChapter} wrap={false}>
                <View style={s.tocChapterHeader}>
                  <Text style={s.tocChapterPill}>Manual {cap.manual}</Text>
                  <Text style={s.tocChapterTitle}>
                    {cap.titulo || `Manual ${cap.manual}`}
                  </Text>
                  <Text style={s.tocChapterCount}>
                    {blocos.length} {blocos.length === 1 ? 'artefato' : 'artefatos'}
                  </Text>
                </View>
                {blocos.map((b, i) => (
                  <View key={b.activity_key} style={s.tocRow}>
                    <Text style={s.tocNumber}>{String(i + 1).padStart(2, '0')}</Text>
                    <Text style={s.tocLabel}>{b.nome || b.activity_key}</Text>
                  </View>
                ))}
              </View>
            );
          })}
          <PageFooter empresa={empresa} />
        </Page>
      ) : null}

      {/* ── 5) 4 Capítulos × N blocos ─────────────────────────────────── */}
      {capitulos.map((cap) => (
        <ChapterPages
          key={cap.manual}
          cap={cap}
          empresa={empresa}
          submissions={submissions}
        />
      ))}

      {/* ── 6) Encerramento ───────────────────────────────────────────── */}
      <Page size={A4} style={s.page}>
        <PageHeader tag="Encerramento" empresa={empresa} />
        <Text style={s.pageTitle}>Próximos passos</Text>
        <View style={s.sectionDivider} />
        <Paragraphs text={data.encerramento || ''} />
        <PageFooter empresa={empresa} />
      </Page>
    </Document>
  );
}

// One chapter = a chapter-cover Page + ONE Page per bloco. Splitting blocos
// across separate <Page> elements (rather than one big wrapping Page) keeps
// each Page's pagination math bounded — a single Page only ever wraps for
// its own bloco, never across 17 blocos. This is what avoided pdfkit's
// translate-overflow crash on long playbooks.
function ChapterPages({
  cap,
  empresa,
  submissions,
}: {
  cap: PlaybookCapitulo;
  empresa: string;
  submissions: NonNullable<PlaybookOutput['submissions']>;
}) {
  const titulo = cap.titulo || `Manual ${cap.manual}`;
  const blocos = cap.blocos ?? [];

  return (
    <>
      {/* Chapter cover */}
      <Page size={A4} style={s.chapterCover}>
        <View style={s.chapterBand}>
          <Image src={maestroLogo} style={s.chapterLogo} />
          <Text style={s.chapterEyebrow}>Capítulo {cap.manual} de 3</Text>
          <View style={s.chapterTitleRule} />
          <Text style={s.chapterTitle}>{titulo}</Text>
        </View>
        <View style={s.chapterBody}>
          {cap.resumo ? (
            <>
              <Text style={s.chapterResumoLabel}>O que você construiu neste manual</Text>
              <RichText style={s.chapterResumo} text={cap.resumo} />
            </>
          ) : null}
          {blocos.length > 0 ? (
            <>
              <Text style={s.chapterListLabel}>
                Artefatos deste capítulo ({blocos.length})
              </Text>
              <View style={s.chapterListGrid}>
                {blocos.map((b, i) => (
                  <View key={b.activity_key} style={s.chapterListItem}>
                    <View style={s.chapterListRow}>
                      <Text style={s.chapterListNumber}>
                        {String(i + 1).padStart(2, '0')}
                      </Text>
                      <Text style={s.chapterListLabelText}>
                        {b.nome || b.activity_key}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </View>
      </Page>

      {/* One Page per bloco. The bloco container allows wrapping so long
          structured submissions (e.g. Touchpoints, SWOT, ICP) flow across a
          continuation page rather than getting clipped. The header block
          (eyebrow + title + rule + "O que é") is wrap={false} so the title
          never lands at the bottom of a page with content on the next.
          The footer block (recap + como_usar) is wrap={false} so those two
          callouts never split — they stay together as a unit. If they
          can't fit at the current page position, react-pdf pushes the
          whole group to the next page; the PageHeader still gives the
          reader context (Manual X · Title). */}
      {blocos.map((b, i) => {
        const sub = submissions[b.activity_key];
        const submissionOutput = sub?.output;
        return (
          <Page key={b.activity_key} size={A4} style={s.page}>
            <PageHeader tag={`Manual ${cap.manual} · ${titulo}`} empresa={empresa} />
            <View style={s.bloco}>
              {/* Sticky header: eyebrow + title + rule + "O que é" label.
                  The RichText body of "O que é" is pulled OUT of the
                  wrap={false} group so it can flow across pages — long
                  o_que_e values were dragging the whole title block to
                  the next page, leaving big top_blank on the previous.
                  minPresenceAhead={90} keeps the title from landing as
                  the last 1–2 lines of a page. */}
              <View wrap={false} minPresenceAhead={90}>
                <Text style={s.blocoEyebrow}>
                  Manual {cap.manual} · Bloco {i + 1} de {blocos.length}
                </Text>
                <Text style={s.blocoTitle}>{b.nome || b.activity_key}</Text>
                <View style={s.blocoTitleRule} />
                <Text style={s.blocoFieldLabel}>O que é</Text>
              </View>
              <RichText style={s.blocoFieldText} text={b.o_que_e || '—'} />

              {/* Sua resposta — per-activity react-pdf renderer that
                  mirrors the live activity's result view. If a key is
                  somehow missing from the registry (shouldn't happen for
                  PLAYBOOK_SOURCE_KEYS), we silently skip the section. */}
              {(() => {
                const Renderer = activityRenderers[b.activity_key];
                if (!Renderer || submissionOutput === undefined) return null;
                return (
                  <>
                    <Text style={s.blocoAnswerLabel}>Sua resposta</Text>
                    <Renderer output={submissionOutput as never} />
                  </>
                );
              })()}

              {/* Sticky footer: a single Bloco-context eyebrow + recap +
                  como_usar, held together so they never split. The
                  minPresenceAhead pushes the whole group to the next
                  physical page if there's not enough room left after the
                  activity content — that page is then preceded by the
                  contextual eyebrow ("Bloco X · Title — Recap & próximos
                  passos") so the reader knows what they're looking at. */}
              <View wrap={false} minPresenceAhead={180}>
                <Text style={s.blocoCloseEyebrow}>
                  Bloco {i + 1} · {b.nome || b.activity_key} — Recap &amp; próximos passos
                </Text>

                {/* Recap consolidado — AI's narrative, in dark grey callout */}
                <View style={s.blocoRecapBox}>
                  <View style={s.blocoRecapAccent} />
                  <View style={s.blocoRecapInner}>
                    <Text style={s.blocoRecapLabel}>Recap consolidado</Text>
                    <BuiltText text={b.o_que_voce_construiu || ''} />
                  </View>
                </View>

                {/* Como usar — soft-red action callout */}
                <View style={s.blocoActionBox}>
                  <View style={s.blocoActionAccent} />
                  <View style={s.blocoActionInner}>
                    <Text style={s.blocoActionLabel}>
                      Como usar nos próximos 30 dias
                    </Text>
                    <RichText style={s.blocoActionText} text={b.como_usar || '—'} />
                  </View>
                </View>
              </View>
            </View>
            <PageFooter empresa={empresa} manual={cap.manual} />
          </Page>
        );
      })}
    </>
  );
}
