import { Buffer } from "buffer";
if (!globalThis.Buffer) globalThis.Buffer = Buffer;

import {
  Document,
  Font,
  Page,
  Text,
  View,
  StyleSheet,
  Image,
} from "@react-pdf/renderer";
import type { RelatorioExecutivoData } from "@/types/devolutiva-docs";

// ── Assets ──────────────────────────────────────────────────────────────────
const _logoUrl = new URL("../../assets/vanguard-product-logo.png", import.meta.url);
const vanguardLogo = _logoUrl.protocol === "file:" ? _logoUrl.pathname : _logoUrl.href;

// ── Font Registration ───────────────────────────────────────────────────────
Font.register({
  family: "Sora",
  fonts: [
    { src: "/fonts/Sora-Regular.ttf", fontWeight: 400 },
    { src: "/fonts/Sora-SemiBold.ttf", fontWeight: 600 },
    { src: "/fonts/Sora-Bold.ttf", fontWeight: 700 },
  ],
});
Font.registerHyphenationCallback((word: string) => [word]);

// ── Colors ──────────────────────────────────────────────────────────────────
const BORDEAUX = "#93000E";
const TEXT_DARK = "#1a1a1a";
const GREY = "#686868";

// ── Styles ──────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  page: {
    fontFamily: "Sora",
    paddingTop: 40,
    paddingBottom: 60,
    paddingHorizontal: 60,
    fontSize: 11,
    color: TEXT_DARK,
    lineHeight: 1.7,
  },
  header: {
    alignItems: "center",
    marginBottom: 30,
  },
  logo: {
    width: 120,
    height: "auto",
  },
  title: {
    fontSize: 28,
    fontWeight: 700,
    color: BORDEAUX,
    marginBottom: 8,
  },
  empresa: {
    fontSize: 14,
    fontWeight: 700,
    color: TEXT_DARK,
    marginBottom: 2,
  },
  subtitulo: {
    fontSize: 10,
    color: GREY,
    marginBottom: 24,
  },
  paragraph: {
    fontSize: 11,
    lineHeight: 1.7,
    color: TEXT_DARK,
    marginBottom: 12,
    textAlign: "justify",
  },
  fraseWrapper: {
    marginTop: 8,
  },
  fraseFinal: {
    fontSize: 11,
    fontWeight: 600,
    color: TEXT_DARK,
    textAlign: "left",
  },
  footer: {
    position: "absolute",
    bottom: 30,
    left: 60,
    right: 60,
    textAlign: "center",
    fontSize: 9,
    color: GREY,
  },
});

// ── Component ───────────────────────────────────────────────────────────────
interface Props {
  data: RelatorioExecutivoData;
}

export function RelatorioExecutivoPdfDoc({ data }: Props) {
  return (
    <Document>
      <Page size="A4" style={s.page} wrap>
        {/* Header with logo — fixed on every page */}
        <View style={s.header} fixed>
          <Image src={vanguardLogo} style={s.logo} />
        </View>

        {/* Title */}
        <Text style={s.title}>RELATÓRIO EXECUTIVO</Text>

        {/* Company info */}
        <Text style={s.empresa}>{data.empresa}</Text>
        <Text style={s.subtitulo}>{data.subtitulo}</Text>

        {/* Body paragraphs */}
        {data.paragrafos.map((p, i) => (
          <Text key={`p-${i}`} style={s.paragraph}>{p}</Text>
        ))}

        {/* Closing paragraphs */}
        {data.fechamento_paragrafos.map((p, i) => (
          <Text key={`f-${i}`} style={s.paragraph}>{p}</Text>
        ))}

        {/* Final phrase (bold, two-line) */}
        {data.frase_final && (
          <View style={s.fraseWrapper}>
            {data.frase_final.split("\n").map((line, i) => (
              <Text key={`fl-${i}`} style={s.fraseFinal}>{line}</Text>
            ))}
          </View>
        )}

        {/* Footer — fixed on every page */}
        <Text style={s.footer} fixed>
          Vanguard | Brl Educação
        </Text>
      </Page>
    </Document>
  );
}
