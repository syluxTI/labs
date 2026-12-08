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
import type { ImplementationTimeline, FaseImplementacao } from "@/types/implementation-timeline";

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
const BORDER = "#e0e0e0";

const s = StyleSheet.create({
  coverPage: {
    backgroundColor: BORDEAUX,
    padding: 60,
    justifyContent: "space-between",
    fontFamily: "Sora",
  },
  contentPage: {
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
  phaseHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 30,
  },
  phaseBadge: {
    backgroundColor: BORDEAUX,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 2,
    marginRight: 14,
    marginTop: 2,
  },
  phaseBadgeText: {
    fontSize: 10,
    fontFamily: "Sora",
    fontWeight: 700,
    color: WHITE,
  },
  phaseTitle: {
    fontSize: 18,
    fontFamily: "Sora",
    fontWeight: 700,
    color: TEXT_DARK,
  },
  phasePeriod: {
    fontSize: 10,
    color: TEXT_LIGHT,
    marginTop: 3,
  },
  sectionLabel: {
    fontSize: 10,
    fontFamily: "Sora",
    fontWeight: 700,
    color: BORDEAUX,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 12,
    marginTop: 32,
  },
  objetivo: {
    fontSize: 12,
    lineHeight: 1.8,
    color: TEXT_MED,
    textAlign: "justify",
    marginBottom: 4,
  },
  execucaoItem: {
    flexDirection: "row",
    marginBottom: 18,
    paddingLeft: 4,
  },
  bullet: {
    fontSize: 13,
    color: BORDEAUX,
    marginRight: 8,
    fontFamily: "Sora",
    fontWeight: 700,
  },
  execucaoText: {
    fontSize: 12,
    lineHeight: 1.6,
    color: TEXT_DARK,
    flex: 1,
  },
  resultado: {
    fontSize: 12,
    lineHeight: 1.7,
    color: TEXT_MED,
    textAlign: "justify",
    borderLeft: `3 solid ${BORDEAUX}`,
    paddingLeft: 14,
    marginTop: 12,
  },
});

function CoverPage({ empresa, subtitulo }: { empresa: string; subtitulo: string }) {
  const year = new Date().getFullYear();

  return (
    <Page size={A4} style={{ flexDirection: "row", fontFamily: "Sora" }}>
      {/* Left bordeaux panel */}
      <View style={{ width: "35%", backgroundColor: BORDEAUX, padding: 40, paddingTop: 60, justifyContent: "flex-start" }}>
        <Text style={{ fontFamily: "Sora", fontWeight: 700, color: WHITE, fontSize: 16, lineHeight: 1.4 }}>
          {"Cronograma de\nImplementação\n"}{year}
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
            {subtitulo || "Cronograma de Implementação"}
          </Text>
        </View>
        <View style={{ marginTop: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ width: 6, height: 6, backgroundColor: TEXT_LIGHT, marginRight: 8 }} />
            <Text style={{ fontSize: 10, color: TEXT_MED }}>9 Meses | Execução Sequencial Estratégica</Text>
          </View>
        </View>
      </View>
    </Page>
  );
}

function PhaseBlock({ fase }: { fase: FaseImplementacao }) {
  return (
    <View>
      {/* Phase header */}
      <View style={s.phaseHeader}>
        <View style={s.phaseBadge}>
          <Text style={s.phaseBadgeText}>FASE {fase.fase}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.phaseTitle}>{fase.nome}</Text>
          <Text style={s.phasePeriod}>{fase.periodo}</Text>
        </View>
      </View>

      {/* Objetivo */}
      <Text style={s.sectionLabel}>Objetivo</Text>
      <Text style={s.objetivo}>{fase.objetivo}</Text>

      {/* Execucoes */}
      <Text style={s.sectionLabel}>Execuções</Text>
      {fase.execucoes.map((acao, i) => (
        <View key={i} style={s.execucaoItem}>
          <Text style={s.bullet}>*</Text>
          <Text style={s.execucaoText}>{acao}</Text>
        </View>
      ))}

      {/* Resultado esperado */}
      <Text style={s.sectionLabel}>Resultado esperado ao final da fase</Text>
      <Text style={s.resultado}>{fase.resultado_esperado}</Text>
    </View>
  );
}

export function ImplementationTimelineDoc({ report }: { report: ImplementationTimeline | null }) {
  if (!report) return <Document><Page><Text>Cronograma nao disponivel</Text></Page></Document>;

  const r = report.report;

  return (
    <Document>
      {/* Cover */}
      <CoverPage
        empresa={r.capa.empresa}
        subtitulo={r.capa.subtitulo}
      />

      {/* One page per phase */}
      {r.fases.map((fase, i) => (
        <Page key={fase.fase} size={A4} style={s.contentPage}>
          <View style={s.headerBar} fixed />
          <Text style={s.headerText} fixed>
            {`Cronograma de Implementação | ${r.capa.empresa}`}
          </Text>

          {i === 0 && (
            <Text style={{ fontSize: 22, fontFamily: "Sora", fontWeight: 700, color: BORDEAUX, marginBottom: 28 }}>
              Cronograma de Implementação
            </Text>
          )}

          <PhaseBlock fase={fase} />

          <View style={s.footer} fixed>
            <Image src={vanguardLogo} style={{ width: 50 }} />
            <Text
              style={s.pageNumber}
              render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
            />
          </View>
        </Page>
      ))}
    </Document>
  );
}

export async function downloadImplementationTimelinePdf(
  report: ImplementationTimeline | null,
  companyName: string
) {
  const blob = await pdf(
    <ImplementationTimelineDoc report={report} />
  ).toBlob();

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `cronograma-implementacao-${companyName.replace(/\s+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
