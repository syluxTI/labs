import { Document, Page, Text, View } from "@react-pdf/renderer";
import { A4, COLORS, pdfStyles as s } from "./pdf-base";
import type { PestelCompletoReport } from "@/types/core/ai-reports";

const IMPACTO_COLOR = { baixo: COLORS.light, medio: "#b57a00", alto: "#a02020" };

export function PestelCompletoPdf({
  report,
  empresa,
}: {
  report: PestelCompletoReport;
  empresa: string;
}) {
  return (
    <Document>
      <Page size={A4} style={s.cover}>
        <View>
          <Text style={s.brand}>CORE — BRL LABS</Text>
          <Text style={{ ...s.coverTitle, marginTop: 40 }}>
            Análise PESTEL Completa
          </Text>
          <Text style={s.coverSubtitle}>{report.capa.empresa ?? empresa}</Text>
        </View>
        <View>
          {report.capa.consultor ? (
            <Text style={s.coverMeta}>Consultor: {report.capa.consultor}</Text>
          ) : null}
          <Text style={s.coverMeta}>Emitido em: {report.capa.data}</Text>
        </View>
      </Page>

      <Page size={A4} style={s.page}>
        <Text style={s.h1}>Introdução</Text>
        <Text style={s.para}>{report.introducao}</Text>

        {report.dimensoes.map((dim) => (
          <View key={dim.id} style={{ marginTop: 10 }} wrap={false}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text style={s.h2}>{dim.label}</Text>
              <Text
                style={{
                  fontSize: 9,
                  fontWeight: 700,
                  color: IMPACTO_COLOR[dim.impacto_no_negocio],
                }}
              >
                Impacto: {dim.impacto_no_negocio.toUpperCase()}
              </Text>
            </View>
            <Text style={s.para}>{dim.panorama}</Text>

            {dim.fatores_relevantes.length > 0 ? (
              <>
                <Text style={s.h3}>Fatores relevantes</Text>
                {dim.fatores_relevantes.map((f, i) => (
                  <View key={i} style={s.bulletRow}>
                    <Text style={s.bulletDot}>•</Text>
                    <Text style={s.bulletText}>{f}</Text>
                  </View>
                ))}
              </>
            ) : null}

            {dim.riscos.length > 0 ? (
              <>
                <Text style={s.h3}>Riscos</Text>
                {dim.riscos.map((r, i) => (
                  <View key={i} style={s.bulletRow}>
                    <Text style={s.bulletDot}>•</Text>
                    <Text style={s.bulletText}>{r}</Text>
                  </View>
                ))}
              </>
            ) : null}

            {dim.oportunidades.length > 0 ? (
              <>
                <Text style={s.h3}>Oportunidades</Text>
                {dim.oportunidades.map((o, i) => (
                  <View key={i} style={s.bulletRow}>
                    <Text style={s.bulletDot}>•</Text>
                    <Text style={s.bulletText}>{o}</Text>
                  </View>
                ))}
              </>
            ) : null}
          </View>
        ))}

        <Text style={s.h1}>Síntese estratégica</Text>
        <Text style={s.para}>{report.sintese_estrategica}</Text>

        <Text style={s.h2}>Recomendações a partir da leitura externa</Text>
        {report.recomendacoes_pela_leitura_externa.map((r, i) => (
          <View key={i} style={s.bulletRow}>
            <Text style={s.bulletDot}>•</Text>
            <Text style={s.bulletText}>{r}</Text>
          </View>
        ))}

        <View style={s.footer} fixed>
          <Text>PESTEL Completo · {empresa}</Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `${pageNumber}/${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}
