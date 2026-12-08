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
import { A } from './salus-pdf-tokens';

// Sora + Symbols, same fonts as the web UI. Browser reads from /fonts/...,
// Node reads from public/fonts/... via process.cwd().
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

const s = StyleSheet.create({
  cover: {
    fontFamily: ['Sora', 'Symbols'],
    backgroundColor: A.pageBg,
    padding: 0,
    color: A.ink,
  },
  coverBand: { paddingTop: 64, paddingBottom: 96, paddingHorizontal: 48 },

  // Pulso wordmark — uses the official SALUS LOGO_1 (horizontal lockup,
  // aspect 371.87:106.37 ≈ 3.496).
  salusLogo: {
    width: 168,
    height: 48,
    marginBottom: 36,
  },

  coverEyebrow: {
    color: A.accentBright,
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginBottom: 14,
  },
  coverRule: { height: 3, backgroundColor: A.accent, width: 44, marginBottom: 18 },
  coverTitle: {
    color: A.white,
    fontSize: 38,
    fontWeight: 700,
    lineHeight: 1.05,
    marginBottom: 14,
  },
  coverSub: {
    color: A.ink,
    fontSize: 13,
    fontWeight: 400,
    opacity: 0.86,
    lineHeight: 1.45,
  },

  coverBody: { paddingTop: 36, paddingHorizontal: 48, paddingBottom: 48 },
  coverEmpresa: { fontSize: 22, fontWeight: 700, color: A.white, marginBottom: 4 },
  coverEmpresario: { fontSize: 11, color: A.mid, fontWeight: 600, marginBottom: 24 },

  coverSummaryRow: { flexDirection: 'row', marginTop: 16 },
  coverSummaryCell: { flex: 1, paddingTop: 10, marginRight: 12 },
  coverSummaryCellTopRule: { height: 2, backgroundColor: A.accent, marginBottom: 8, width: '100%' },
  coverSummaryLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    color: A.mid,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  coverSummaryValue: { fontSize: 14, fontWeight: 700, color: A.white },

  page: {
    fontFamily: ['Sora', 'Symbols'],
    backgroundColor: A.pageBg,
    paddingTop: 28,
    paddingBottom: 48,
    paddingHorizontal: 44,
    fontSize: 10,
    color: A.ink,
    lineHeight: 1.55,
  },
  pageHeader: { flexDirection: 'row', alignItems: 'center', paddingBottom: 8 },
  pageHeaderTag: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 2.4,
    textTransform: 'uppercase',
    color: A.accentBright,
    flex: 1,
  },
  pageHeaderEmpresa: { fontSize: 8, color: A.mid, fontWeight: 600 },
  pageHeaderRule: { height: 0.6, backgroundColor: A.line, marginBottom: 14 },

  sectionEyebrow: {
    color: A.accentBright,
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  sectionRule: { height: 2, backgroundColor: A.accent, width: 28, marginBottom: 12 },
  paragraph: { fontSize: 10, color: A.ink, marginBottom: 8, lineHeight: 1.55 },
  block: { marginBottom: 22 },

  card: {
    backgroundColor: A.surface,
    borderLeftWidth: 3,
    borderLeftColor: A.accent,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  cardEyebrow: {
    color: A.mid,
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  cardTitle: { fontSize: 11.5, fontWeight: 700, color: A.white, marginBottom: 6 },
  cardBody: { fontSize: 9.5, color: A.ink, lineHeight: 1.55 },

  footer: {
    position: 'absolute',
    left: 44,
    right: 44,
    bottom: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: A.mid,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
});

export interface SalusBlocoOutput {
  pdf_ready: boolean;
  empresa: {
    nome: string;
    segmento: string | null;
    empresario: string | null;
    produto: string | null;
    anos_mercado: number | null;
    funcionarios: number | null;
    dores: string | null;
  };
  bloco: { titulo: string; dia: number; ordem: number };
  resumo: string;
  atividades: Array<{ activity_key: string; titulo: string; output_text: string }>;
  validacao?: string;
  gaps?: string[];
  recomendacoes_30d?: string[];
  aplicacao_pratica: string;
  proximos_passos: string;
}

function bulletize(text: string): string[] {
  return text
    .split(/\n/)
    .map((l) => l.replace(/^[-•·]\s?/, '').trim())
    .filter((l) => l.length > 0);
}

function SalusWordmark() {
  return <Image src={salusLogo} style={s.salusLogo} />;
}

function PageHeader({ tag, empresa }: { tag: string; empresa: string }) {
  return (
    <View fixed>
      <View style={s.pageHeader}>
        <Text style={s.pageHeaderTag}>{tag}</Text>
        <Text style={s.pageHeaderEmpresa}>{empresa}</Text>
      </View>
      <View style={s.pageHeaderRule} />
    </View>
  );
}

function Footer({ tag }: { tag: string }) {
  return (
    <View style={s.footer} fixed>
      <Text>{tag}</Text>
      <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
  );
}

/**
 * Pulso-branded A4 PDF for a single bloco document. Mindful Blue (#5EC3E6)
 * primary on near-black background, mirroring the live `.salus-theme.dark`
 * tokens. Shared by both the in-app "Baixar PDF" button and the CLI batch
 * renderer in scripts/salus-block-docs.tsx.
 */
export function SalusBlocoPdf({ data }: { data: SalusBlocoOutput }) {
  const headerTag = `SALUS · DIA ${data.bloco.dia} · BLOCO ${data.bloco.ordem}`;
  const empresaShort = data.empresa.nome;
  const aplicacaoLines = bulletize(data.aplicacao_pratica);

  return (
    <Document>
      {/* COVER */}
      <Page size={A4} style={s.cover}>
        <View style={s.coverBand}>
          <SalusWordmark />
          <Text style={s.coverEyebrow}>{headerTag}</Text>
          <View style={s.coverRule} />
          <Text style={s.coverTitle}>{data.bloco.titulo}</Text>
          <Text style={s.coverSub}>
            Documento consolidado do bloco · síntese das suas Aplique-Agora.
          </Text>
        </View>
        <View style={s.coverBody}>
          <Text style={s.coverEmpresa}>{data.empresa.nome}</Text>
          <Text style={s.coverEmpresario}>
            {data.empresa.empresario ?? '—'}
            {data.empresa.segmento ? ` · ${data.empresa.segmento}` : ''}
          </Text>
          <View style={s.coverSummaryRow}>
            <View style={s.coverSummaryCell}>
              <View style={s.coverSummaryCellTopRule} />
              <Text style={s.coverSummaryLabel}>Anos de mercado</Text>
              <Text style={s.coverSummaryValue}>{data.empresa.anos_mercado ?? '—'}</Text>
            </View>
            <View style={s.coverSummaryCell}>
              <View style={s.coverSummaryCellTopRule} />
              <Text style={s.coverSummaryLabel}>Funcionários</Text>
              <Text style={s.coverSummaryValue}>{data.empresa.funcionarios ?? '—'}</Text>
            </View>
            <View style={s.coverSummaryCell}>
              <View style={s.coverSummaryCellTopRule} />
              <Text style={s.coverSummaryLabel}>Atividades</Text>
              <Text style={s.coverSummaryValue}>{data.atividades.length}</Text>
            </View>
          </View>
          {data.empresa.dores && (
            <View style={{ marginTop: 28 }}>
              <Text style={s.coverSummaryLabel}>Dores principais</Text>
              <Text style={{ fontSize: 10, color: A.ink, lineHeight: 1.55, marginTop: 4 }}>
                {data.empresa.dores}
              </Text>
            </View>
          )}
        </View>
      </Page>

      {/* CONTENT */}
      <Page size={A4} style={s.page} wrap>
        <PageHeader tag={headerTag} empresa={empresaShort} />

        <View style={s.block}>
          <Text style={s.sectionEyebrow}>Resumo</Text>
          <View style={s.sectionRule} />
          <Text style={s.paragraph}>{data.resumo}</Text>
        </View>

        <View style={s.block}>
          <Text style={s.sectionEyebrow}>Atividades</Text>
          <View style={s.sectionRule} />
          {data.atividades.map((a, i) => (
            <View key={a.activity_key} style={s.card} wrap={false}>
              <Text style={s.cardEyebrow}>{`Aplique ${i + 1} · ${a.activity_key}`}</Text>
              <Text style={s.cardTitle}>{a.titulo}</Text>
              <Text style={s.cardBody}>{a.output_text}</Text>
            </View>
          ))}
        </View>

        {data.validacao && (
          <View style={s.block} wrap={false}>
            <Text style={s.sectionEyebrow}>Validação crítica</Text>
            <View style={s.sectionRule} />
            <Text style={s.paragraph}>{data.validacao}</Text>
          </View>
        )}

        {data.gaps && data.gaps.length > 0 && (
          <View style={s.block} wrap={false}>
            <Text style={s.sectionEyebrow}>Gaps a endereçar</Text>
            <View style={s.sectionRule} />
            {data.gaps.map((g, i) => (
              <Text key={i} style={s.paragraph}>{`▸ ${g}`}</Text>
            ))}
          </View>
        )}

        {data.recomendacoes_30d && data.recomendacoes_30d.length > 0 && (
          <View style={s.block} wrap={false}>
            <Text style={s.sectionEyebrow}>Recomendações · próximos 30 dias</Text>
            <View style={s.sectionRule} />
            {data.recomendacoes_30d.map((r, i) => (
              <Text key={i} style={s.paragraph}>{`${i + 1}. ${r}`}</Text>
            ))}
          </View>
        )}

        <View style={s.block} wrap={false}>
          <Text style={s.sectionEyebrow}>Aplicação prática · rotina</Text>
          <View style={s.sectionRule} />
          {aplicacaoLines.length > 0 ? (
            aplicacaoLines.map((l, i) => (
              <Text key={i} style={s.paragraph}>{`• ${l}`}</Text>
            ))
          ) : (
            <Text style={s.paragraph}>{data.aplicacao_pratica}</Text>
          )}
        </View>

        <View style={s.block} wrap={false}>
          <Text style={s.sectionEyebrow}>Próximos passos</Text>
          <View style={s.sectionRule} />
          <Text style={s.paragraph}>{data.proximos_passos}</Text>
        </View>

        <Footer tag={headerTag} />
      </Page>
    </Document>
  );
}
