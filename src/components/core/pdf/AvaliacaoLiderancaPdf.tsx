import { Document, Page, Text, View } from "@react-pdf/renderer";
import { A4, COLORS, pdfStyles as s } from "./pdf-base";
import { AVALIACAO_LIDERANCA_BLOCKS } from "@/data/core/avaliacao-lideranca";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import type { AvaliacaoLiderancaContent } from "@/types/core/ai-reports";

export function AvaliacaoLiderancaPdf({
  empresa,
  content,
}: {
  empresa: string;
  content: AvaliacaoLiderancaContent;
}) {
  const faixaLabel = {
    alto: "Alto — progressão ao próximo ciclo",
    medio: "Médio — condicional",
    baixo: "Baixo — permanência com desenvolvimento",
    critico: "Crítico — reavaliação",
  }[content.computed.faixa];

  return (
    <Document>
      <Page size={A4} style={s.page}>
        <Text style={s.brand}>CORE — BRL LABS</Text>
        <Text style={s.h1}>Avaliação de Maturidade de Liderança</Text>
        <Text style={{ color: COLORS.med, marginBottom: 4 }}>
          Líder: <Text style={{ fontWeight: 700 }}>{content.participant_name}</Text>
          {content.pilar
            ? ` · Pilar: ${PILAR_LABELS[content.pilar as Pilar]}`
            : ""}
        </Text>
        <Text style={{ color: COLORS.med, marginBottom: 10 }}>
          Empresa: {empresa}
        </Text>

        <View style={s.callout}>
          <Text style={{ fontWeight: 700, fontSize: 14 }}>
            Score: {content.computed.total}/100
          </Text>
          <Text style={{ marginTop: 2 }}>{faixaLabel}</Text>
          <Text style={{ marginTop: 4, fontSize: 9 }}>
            {content.computed.recomendacao}
          </Text>
        </View>

        <Text style={s.h2}>Detalhamento por bloco</Text>
        {AVALIACAO_LIDERANCA_BLOCKS.map((block) => {
          const total = content.computed.by_block[block.id] ?? 0;
          return (
            <View key={block.id} style={{ marginBottom: 10 }} wrap={false}>
              <Text style={s.h3}>
                {block.title} — {total}/{block.affirmations.length * 5}
              </Text>
              {block.affirmations.map((aff) => (
                <View
                  key={aff.id}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    paddingVertical: 2,
                    borderBottomWidth: 0.5,
                    borderBottomColor: COLORS.line,
                  }}
                >
                  <Text style={{ flex: 1, paddingRight: 10 }}>{aff.text}</Text>
                  <Text
                    style={{ width: 30, textAlign: "right", fontWeight: 700 }}
                  >
                    {content.scores[aff.id] ?? "—"}
                  </Text>
                </View>
              ))}
              {content.observacoes_por_bloco[block.id] ? (
                <Text
                  style={{
                    fontSize: 9,
                    color: COLORS.med,
                    fontStyle: "italic",
                    marginTop: 4,
                  }}
                >
                  {content.observacoes_por_bloco[block.id]}
                </Text>
              ) : null}
            </View>
          );
        })}

        <View style={s.footer} fixed>
          <Text>Avaliação de Liderança · {empresa}</Text>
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
