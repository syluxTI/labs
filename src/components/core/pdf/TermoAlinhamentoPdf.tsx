import { Document, Page, Text, View } from "@react-pdf/renderer";
import { A4, fmtBR, pdfStyles as s } from "./pdf-base";
import { TERMO_ALINHAMENTO_CLAUSES } from "@/data/core/termo-alinhamento";

export interface TermoAlinhamentoPdfProps {
  empresa: string;
  dono: string;
  ciclo: string;
  signedAt: string | null;
}

/** Static document — no AI. Renders the 10 canonical clauses + signature. */
export function TermoAlinhamentoPdf({
  empresa,
  dono,
  ciclo,
  signedAt,
}: TermoAlinhamentoPdfProps) {
  return (
    <Document>
      <Page size={A4} style={s.cover}>
        <View>
          <Text style={s.brand}>CORE — BRL LABS</Text>
          <Text style={{ ...s.coverTitle, marginTop: 40 }}>
            Termo de Alinhamento
          </Text>
          <Text style={s.coverSubtitle}>
            Premissas do programa CORE para {empresa}
          </Text>
        </View>
        <View>
          <Text style={s.coverMeta}>Ciclo: {ciclo}</Text>
          <Text style={s.coverMeta}>
            Assinado em: {fmtBR(signedAt)}
          </Text>
        </View>
      </Page>

      <Page size={A4} style={s.page}>
        <Text style={s.h1}>Limites da metodologia</Text>
        <Text style={s.para}>
          O programa CORE opera dentro de limites explícitos para garantir foco,
          consistência e corresponsabilidade. A aceitação deste termo pelo dono
          do cliente é condição para o início do ciclo.
        </Text>

        {TERMO_ALINHAMENTO_CLAUSES.map((clause, i) => (
          <View key={clause.id} wrap={false} style={{ marginBottom: 10 }}>
            <Text style={s.h3}>
              {i + 1}. {clause.title}
            </Text>
            <Text>{clause.body}</Text>
          </View>
        ))}

        <View style={s.hr} />

        <View style={s.callout} wrap={false}>
          <Text style={{ fontWeight: 700, marginBottom: 4 }}>
            Assinatura do dono
          </Text>
          <Text>
            Eu, {dono}, na qualidade de dono da empresa {empresa}, li e
            concordo com os limites e responsabilidades descritos acima.
          </Text>
          <Text style={{ marginTop: 8, color: "#555" }}>
            Data da assinatura: {fmtBR(signedAt)}
          </Text>
        </View>

        <View style={s.footer} fixed>
          <Text>Termo de Alinhamento CORE · {empresa}</Text>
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
