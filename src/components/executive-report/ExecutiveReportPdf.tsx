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
  Image,
} from "@react-pdf/renderer";
import type { ExecutiveReport } from "@/types/executive-report";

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

const A4: [number, number] = [595.28, 841.89];

const BORDEAUX = "#93000E";
const BORDEAUX_DARK = "#5a0008";
const WHITE = "#ffffff";
const TEXT_DARK = "#1a1a1a";
const TEXT_MED = "#555555";
const TEXT_LIGHT = "#888888";

const s = StyleSheet.create({
  coverPage: {
    backgroundColor: BORDEAUX,
    padding: 60,
    justifyContent: "space-between",
    fontFamily: "Sora",
  },
  narrativePage: {
    paddingTop: 50,
    paddingBottom: 60,
    paddingHorizontal: 60,
    fontFamily: "Sora",
    fontSize: 11,
    color: TEXT_DARK,
  },
  headerBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: BORDEAUX,
  },
  headerText: {
    position: "absolute",
    top: 14,
    right: 60,
    fontSize: 8,
    color: TEXT_LIGHT,
    fontFamily: "Sora",
    fontWeight: 400,
  },
  paragraph: {
    fontSize: 11,
    lineHeight: 1.75,
    color: TEXT_MED,
    textAlign: "justify",
    marginBottom: 14,
  },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 60,
    right: 60,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerText: {
    fontSize: 7,
    color: TEXT_LIGHT,
  },
  pageNumber: {
    fontSize: 7,
    color: TEXT_LIGHT,
  },
});

function CoverPage({ empresa, subtitulo }: { empresa: string; subtitulo: string }) {
  const year = new Date().getFullYear();

  return (
    <Page size={A4} style={{ flexDirection: "row", fontFamily: "Sora" }}>
      {/* Left bordeaux panel */}
      <View style={{ width: "35%", backgroundColor: BORDEAUX, padding: 40, paddingTop: 60, justifyContent: "flex-start" }}>
        <Text style={{ fontFamily: "Sora", fontWeight: 700, color: WHITE, fontSize: 16, lineHeight: 1.4 }}>
          {"Relatório\nExecutivo\n"}{year}
        </Text>
        <Image src={brlLogo} style={{ position: "absolute", bottom: 40, left: 40, width: 120 }} />
      </View>
      {/* Right content panel */}
      <View style={{ width: "65%", backgroundColor: "#f5f5f5", padding: 60, justifyContent: "center" }}>
        <Image src={vanguardLogo} style={{ width: 220, marginBottom: 30 }} />
        <Text style={{ fontFamily: "Sora", fontWeight: 700, fontSize: 40, color: BORDEAUX, lineHeight: 1.15, marginBottom: 16 }}>
          {empresa}
        </Text>
        <View style={{ borderLeft: `3 solid ${TEXT_LIGHT}`, paddingLeft: 14, marginBottom: 30 }}>
          <Text style={{ fontFamily: "Sora", fontWeight: 400, fontSize: 14, color: TEXT_MED, lineHeight: 1.4 }}>
            {subtitulo || "Relatório Executivo"}
          </Text>
        </View>
        <View style={{ marginTop: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ width: 6, height: 6, backgroundColor: TEXT_LIGHT, marginRight: 8 }} />
            <Text style={{ fontSize: 10, color: TEXT_MED }}>Consultoria BRL Vanguard</Text>
          </View>
        </View>
      </View>
    </Page>
  );
}

function NarrativePages({ paragrafos, empresa }: { paragrafos: string[]; empresa: string }) {
  return (
    <Page size={A4} style={s.narrativePage} wrap>
      {/* Header */}
      <View style={s.headerBar} fixed />
      <Text style={s.headerText} fixed>
        {`Relatório Executivo | ${empresa}`}
      </Text>

      {/* Body paragraphs — react-pdf wraps across pages automatically */}
      <View style={{ marginTop: 16 }}>
        {paragrafos.map((text, i) => (
          <Text key={i} style={s.paragraph}>
            {text}
          </Text>
        ))}
      </View>

      {/* Footer (fixed on every page) */}
      <View style={s.footer} fixed>
        <Image src={vanguardLogo} style={{ width: 50 }} />
        <Text
          style={s.pageNumber}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
        />
      </View>
    </Page>
  );
}

export function ExecutiveReportDoc({ report }: { report: ExecutiveReport | null }) {
  if (!report) return <Document><Page><Text>Relatório não disponível</Text></Page></Document>;

  const r = report.report;

  return (
    <Document>
      <CoverPage
        empresa={r.capa.empresa}
        subtitulo={r.capa.subtitulo}
      />
      <NarrativePages
        paragrafos={r.paragrafos}
        empresa={r.capa.empresa}
      />
    </Document>
  );
}

export async function downloadExecutiveReportPdf(
  report: ExecutiveReport | null,
  companyName: string
) {
  const blob = await pdf(
    <ExecutiveReportDoc report={report} />
  ).toBlob();

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `relatorio-executivo-${companyName.replace(/\s+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
