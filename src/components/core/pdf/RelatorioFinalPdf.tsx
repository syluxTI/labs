import { Document, Page, Text, View } from "@react-pdf/renderer";
import { A4, COLORS, pdfStyles as s } from "./pdf-base";
import { PILAR_LABELS } from "@/lib/core-methodology";
import type { RelatorioFinalReport } from "@/types/core/ai-reports";

const STATUS_COLOR = {
  atingido: COLORS.primary,
  parcial: "#b57a00",
  nao_atingido: "#a02020",
};

export function RelatorioFinalPdf({
  report,
  empresa,
}: {
  report: RelatorioFinalReport;
  empresa: string;
}) {
  return (
    <Document>
      <Page size={A4} style={s.cover}>
        <View>
          <Text style={s.brand}>CORE — BRL LABS</Text>
          <Text style={{ ...s.coverTitle, marginTop: 40 }}>
            Relatório Final do Ciclo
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
        <Text style={s.h1}>Sumário executivo</Text>
        <Text style={s.para}>{report.sumario_executivo}</Text>

        <Text style={s.h2}>Jornada do ciclo</Text>
        <Text style={s.para}>{report.jornada_do_ciclo}</Text>

        <Text style={s.h1}>Estado inicial × final</Text>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1, padding: 10, borderWidth: 1, borderColor: COLORS.line, borderRadius: 4 }}>
            <Text style={s.h3}>Entrada do ciclo</Text>
            <Text style={s.para}>{report.estado_inicial.resumo}</Text>
            {report.estado_inicial.principais_gargalos.map((g, i) => (
              <View key={i} style={s.bulletRow}>
                <Text style={s.bulletDot}>•</Text>
                <Text style={s.bulletText}>{g}</Text>
              </View>
            ))}
          </View>
          <View style={{ flex: 1, padding: 10, borderWidth: 1, borderColor: COLORS.primary, borderRadius: 4 }}>
            <Text style={s.h3}>Saída do ciclo</Text>
            <Text style={s.para}>{report.estado_final.resumo}</Text>
            {report.estado_final.conquistas.map((c, i) => (
              <View key={i} style={s.bulletRow}>
                <Text style={s.bulletDot}>•</Text>
                <Text style={s.bulletText}>{c}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={s.h2}>Comparativo por pilar</Text>
        <View style={s.tableHeader}>
          <Text style={{ ...s.tableCell, flex: 1 }}>Pilar</Text>
          <Text style={{ ...s.tableCell, width: 55 }}>Inicial</Text>
          <Text style={{ ...s.tableCell, width: 55 }}>Final</Text>
          <Text style={{ ...s.tableCell, width: 50 }}>Δ</Text>
          <Text style={{ ...s.tableCell, flex: 2 }}>Comentário</Text>
        </View>
        {report.comparativo_por_pilar.map((p) => (
          <View key={p.pilar} style={s.tableRow}>
            <Text style={{ ...s.tableCell, flex: 1 }}>
              {PILAR_LABELS[p.pilar]}
            </Text>
            <Text style={{ ...s.tableCell, width: 55 }}>
              {p.score_inicial.toFixed(1)}
            </Text>
            <Text style={{ ...s.tableCell, width: 55 }}>
              {p.score_final.toFixed(1)}
            </Text>
            <Text
              style={{
                ...s.tableCell,
                width: 50,
                fontWeight: 700,
                color: p.delta > 0 ? COLORS.primary : p.delta < 0 ? "#a02020" : COLORS.med,
              }}
            >
              {p.delta >= 0 ? "+" : ""}
              {p.delta.toFixed(1)}
            </Text>
            <Text style={{ ...s.tableCell, flex: 2 }}>{p.comentario}</Text>
          </View>
        ))}

        <Text style={s.h2}>Resultados dos Key Results</Text>
        {report.resultados_dos_kr.map((kr, i) => (
          <View key={i} style={{ marginBottom: 8 }} wrap={false}>
            <Text style={{ fontWeight: 700 }}>
              <Text style={{ color: STATUS_COLOR[kr.status] }}>
                {kr.status === "atingido" ? "✓" : kr.status === "parcial" ? "~" : "✗"}
              </Text>{" "}
              [{PILAR_LABELS[kr.pilar]}] {kr.kr}
            </Text>
            <Text style={{ fontSize: 9, color: COLORS.med }}>
              Baseline: {kr.baseline} · Alvo: {kr.alvo} · Resultado:{" "}
              {kr.resultado}
            </Text>
          </View>
        ))}

        <Text style={s.h2}>Aprendizados</Text>
        {report.aprendizados.map((a, i) => (
          <View key={i} style={s.bulletRow}>
            <Text style={s.bulletDot}>•</Text>
            <Text style={s.bulletText}>{a}</Text>
          </View>
        ))}

        <Text style={s.h2}>Recomendações para o próximo ciclo</Text>
        {report.recomendacoes_proximo_ciclo.map((r, i) => (
          <View key={i} style={s.bulletRow}>
            <Text style={s.bulletDot}>•</Text>
            <Text style={s.bulletText}>{r}</Text>
          </View>
        ))}

        <Text style={s.h1}>Conclusão</Text>
        <Text style={s.para}>{report.conclusao}</Text>

        <View style={s.footer} fixed>
          <Text>Relatório Final · {empresa}</Text>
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
