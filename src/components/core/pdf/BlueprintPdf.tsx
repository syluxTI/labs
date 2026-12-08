import { Document, Page, Text, View } from "@react-pdf/renderer";
import { A4, pdfStyles as s } from "./pdf-base";
import { PILAR_LABELS } from "@/lib/core-methodology";
import type { BlueprintReport } from "@/types/core/ai-reports";

export function BlueprintPdf({
  report,
  empresa,
}: {
  report: BlueprintReport;
  empresa: string;
}) {
  const pilarLabel = PILAR_LABELS[report.pilar];
  return (
    <Document>
      <Page size={A4} style={s.cover}>
        <View>
          <Text style={s.brand}>CORE — BRL LABS</Text>
          <Text style={{ ...s.coverTitle, marginTop: 40 }}>
            Blueprint da Área
          </Text>
          <Text style={s.coverSubtitle}>
            {pilarLabel} · {report.capa.empresa ?? empresa}
          </Text>
        </View>
        <View>
          {report.capa.consultor ? (
            <Text style={s.coverMeta}>Consultor: {report.capa.consultor}</Text>
          ) : null}
          <Text style={s.coverMeta}>Emitido em: {report.capa.data}</Text>
        </View>
      </Page>

      <Page size={A4} style={s.page}>
        <Text style={s.h1}>{pilarLabel} — Blueprint</Text>

        <Text style={s.h2}>Propósito no negócio</Text>
        <Text style={s.para}>{report.proposito_no_negocio}</Text>

        <Text style={s.h2}>Conexão com outros pilares</Text>
        <Text style={s.para}>{report.conexao_outros_pilares}</Text>

        <Text style={s.h2}>Estrutura funcional</Text>
        <Text style={s.h3}>Papéis</Text>
        {report.estrutura_funcional.papeis.map((papel, i) => (
          <View key={i} style={{ marginBottom: 6 }}>
            <Text style={{ fontWeight: 700 }}>{papel.nome}</Text>
            {papel.responsabilidades.map((r, j) => (
              <View key={j} style={s.bulletRow}>
                <Text style={s.bulletDot}>•</Text>
                <Text style={s.bulletText}>{r}</Text>
              </View>
            ))}
          </View>
        ))}
        <Text style={s.h3}>Atividades críticas</Text>
        {report.estrutura_funcional.atividades_criticas.map((a, i) => (
          <View key={i} style={s.bulletRow}>
            <Text style={s.bulletDot}>•</Text>
            <Text style={s.bulletText}>{a}</Text>
          </View>
        ))}

        <Text style={s.h2}>Processos críticos</Text>
        {report.processos_criticos.map((p, i) => (
          <View key={i} style={s.callout} wrap={false}>
            <Text style={{ fontWeight: 700 }}>
              {p.nome} (dono: {p.dono})
            </Text>
            <Text style={{ marginTop: 2 }}>{p.descricao}</Text>
          </View>
        ))}

        <Text style={s.h2}>Indicadores gerenciais</Text>
        <View style={s.tableHeader}>
          <Text style={{ ...s.tableCell, flex: 1 }}>Indicador</Text>
          <Text style={{ ...s.tableCell, flex: 2 }}>O que mede</Text>
          <Text style={{ ...s.tableCell, flex: 2 }}>Uso na gestão</Text>
        </View>
        {report.indicadores_gerenciais.map((ind, i) => (
          <View key={i} style={s.tableRow}>
            <Text style={{ ...s.tableCell, flex: 1 }}>{ind.nome}</Text>
            <Text style={{ ...s.tableCell, flex: 2 }}>{ind.o_que_mede}</Text>
            <Text style={{ ...s.tableCell, flex: 2 }}>{ind.uso_na_gestao}</Text>
          </View>
        ))}

        <Text style={s.h2}>Estado atual</Text>
        <Text style={s.para}>{report.estado_atual}</Text>

        <Text style={s.h2}>Estado alvo ao final do ciclo</Text>
        <Text style={s.para}>{report.estado_alvo_fim_ciclo}</Text>

        <Text style={s.h2}>Gap analysis</Text>
        {report.gap_analysis.map((g, i) => (
          <View key={i} style={{ marginBottom: 4 }}>
            <Text style={{ fontWeight: 700 }}>{g.dimensao}:</Text>
            <Text>{g.gap}</Text>
          </View>
        ))}

        <Text style={s.h2}>Diretrizes de execução</Text>
        {report.diretrizes_execucao.map((d, i) => (
          <View key={i} style={s.bulletRow}>
            <Text style={s.bulletDot}>•</Text>
            <Text style={s.bulletText}>{d}</Text>
          </View>
        ))}

        <View style={s.footer} fixed>
          <Text>Blueprint · {pilarLabel} · {empresa}</Text>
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
