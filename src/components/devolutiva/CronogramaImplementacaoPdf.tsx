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
import type { CronogramaImplementacaoData } from "@/types/devolutiva-docs";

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
    lineHeight: 1.5,
  },
  header: {
    alignItems: "center",
    marginBottom: 30,
  },
  logo: {
    width: 120,
    height: "auto",
  },
  // Main title block
  mainTitle: {
    fontSize: 28,
    fontWeight: 700,
    color: TEXT_DARK,
    marginBottom: 0,
  },
  meses: {
    fontSize: 20,
    fontWeight: 400,
    color: TEXT_DARK,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 12,
    color: GREY,
    marginBottom: 16,
  },
  hr: {
    borderBottomWidth: 1,
    borderBottomColor: "#cccccc",
    marginBottom: 28,
  },
  // Phase
  phaseTitle: {
    fontSize: 20,
    fontWeight: 700,
    color: BORDEAUX,
    marginBottom: 6,
  },
  periodo: {
    fontSize: 11,
    color: GREY,
    marginBottom: 6,
  },
  objetivo: {
    fontSize: 11,
    color: TEXT_DARK,
    marginBottom: 10,
  },
  execLabel: {
    fontSize: 11,
    fontWeight: 600,
    color: TEXT_DARK,
    marginBottom: 6,
  },
  bulletRow: {
    flexDirection: "row",
    marginBottom: 3,
    paddingLeft: 12,
  },
  bulletChar: {
    fontSize: 11,
    color: TEXT_DARK,
    width: 14,
  },
  bulletText: {
    fontSize: 11,
    color: TEXT_DARK,
    flex: 1,
  },
  resultLabel: {
    fontSize: 11,
    fontWeight: 600,
    color: TEXT_DARK,
    marginTop: 10,
  },
  resultText: {
    fontSize: 11,
    color: TEXT_DARK,
    marginBottom: 28,
  },
  // Visão Final
  visaoTitle: {
    fontSize: 22,
    fontWeight: 700,
    color: BORDEAUX,
    marginBottom: 12,
  },
  resumoLine: {
    fontSize: 11,
    color: TEXT_DARK,
    marginBottom: 3,
  },
  citacao: {
    fontSize: 13,
    fontWeight: 600,
    color: TEXT_DARK,
    textAlign: "center",
    marginTop: 24,
    lineHeight: 1.6,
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
  data: CronogramaImplementacaoData;
}

export function CronogramaImplementacaoPdfDoc({ data }: Props) {
  return (
    <Document>
      <Page size="A4" style={s.page} wrap>
        {/* Header with logo — fixed on every page */}
        <View style={s.header} fixed>
          <Image src={vanguardLogo} style={s.logo} />
        </View>

        {/* Title block */}
        <Text style={s.mainTitle}>CRONOGRAMA DE IMPLEMENTAÇÃO</Text>
        <Text style={s.meses}>9 MESES</Text>
        <Text style={s.subtitle}>Execução Sequencial Estratégica</Text>
        <View style={s.hr} />

        {/* Phases */}
        {data.fases.map((fase) => (
          <View key={fase.fase} wrap={false}>
            <Text style={s.phaseTitle}>
              FASE {fase.fase} — {fase.nome.toUpperCase()}
            </Text>
            <Text style={s.periodo}>{fase.periodo}</Text>
            <Text style={s.objetivo}>Objetivo: {fase.objetivo}</Text>

            <Text style={s.execLabel}>Execuções:</Text>
            {fase.execucoes.map((exec, j) => (
              <View key={j} style={s.bulletRow}>
                <Text style={s.bulletChar}>●</Text>
                <Text style={s.bulletText}>{exec}</Text>
              </View>
            ))}

            <Text style={s.resultLabel}>Resultado esperado:</Text>
            <Text style={s.resultText}>{fase.resultado_esperado}</Text>
          </View>
        ))}

        {/* Visão Final */}
        <View wrap={false}>
          <Text style={s.visaoTitle}>VISÃO FINAL</Text>
          {data.visao_final.resumo_fases.map((line, i) => (
            <Text key={i} style={s.resumoLine}>{line}</Text>
          ))}
          <Text style={s.citacao}>"{data.visao_final.citacao}"</Text>
        </View>

        {/* Footer — fixed on every page */}
        <Text style={s.footer} fixed>
          Vanguard | Brl Educação
        </Text>
      </Page>
    </Document>
  );
}
