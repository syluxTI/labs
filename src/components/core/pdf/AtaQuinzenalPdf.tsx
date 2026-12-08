import { Document, Page, Text, View } from "@react-pdf/renderer";
import { A4, fmtBR, pdfStyles as s } from "./pdf-base";
import type { AtaContent } from "@/pages/core/engagements/fase5/AtaQuinzenalPage";

export function AtaQuinzenalPdf({
  empresa,
  dataReuniao,
  content,
}: {
  empresa: string;
  dataReuniao: string;
  content: AtaContent;
}) {
  return (
    <Document>
      <Page size={A4} style={s.page}>
        <Text style={s.brand}>CORE — BRL LABS</Text>
        <Text style={s.h1}>Ata da Reunião Quinzenal</Text>
        <Text style={{ color: "#555", marginBottom: 10 }}>
          {empresa} — {fmtBR(dataReuniao)}
        </Text>

        <View style={s.hr} />

        <Text style={s.h3}>Resumo da reunião</Text>
        <Text style={s.para}>{content.resumo_reuniao || "—"}</Text>

        <Text style={s.h3}>Participantes</Text>
        <Text style={s.para}>{content.participantes || "—"}</Text>

        <Text style={s.h3}>Revisão da última quinzena</Text>
        <Text style={s.para}>{content.revisao_ultima_quinzena || "—"}</Text>

        <Text style={s.h3}>Análise de indicadores</Text>
        <Text style={s.para}>{content.analise_indicadores || "—"}</Text>

        <Text style={s.h3}>Diagnóstico dos desvios</Text>
        <Text style={s.para}>{content.diagnostico_desvios || "—"}</Text>

        <Text style={s.h3}>Ações da próxima quinzena</Text>
        <Text style={s.para}>{content.acoes_proxima_quinzena || "—"}</Text>

        <Text style={s.h3}>Bloqueios</Text>
        <Text style={s.para}>{content.bloqueios || "—"}</Text>

        <View style={s.footer} fixed>
          <Text>Ata · {empresa}</Text>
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
