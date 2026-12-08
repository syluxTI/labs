import { Document, Page, Text, View } from "@react-pdf/renderer";
import { A4, COLORS, fmtBR, pdfStyles as s } from "./pdf-base";
import {
  CICLO_LABELS,
  PILAR_LABELS,
  type Pilar,
} from "@/lib/core-methodology";
import { CHECKLIST_MATURIDADE } from "@/data/core/checklist-maturidade";

/**
 * Shape of what the DiagnosticoPage stores in `core.artifacts.content`.
 * Re-declared here (not imported) to keep the PDF standalone.
 */
interface ChecklistContent {
  answers: Record<
    string,
    {
      score: number | null;
      hasEvidence: boolean;
      justification: string;
    }
  >;
  pilarJustifications: Partial<Record<Pilar, string>>;
  computed?: {
    pilarScores: Array<{
      pilar: Pilar;
      average: number;
      answered: number;
      total: number;
    }>;
    overallAverage: number;
    suggestedCiclo: keyof typeof CICLO_LABELS | null;
  };
}

export interface ChecklistPdfProps {
  empresa: string;
  dono: string;
  signedAt: string | null;
  content: ChecklistContent;
}

export function ChecklistMaturidadePdf({
  empresa,
  dono,
  signedAt,
  content,
}: ChecklistPdfProps) {
  const pilarScores = content.computed?.pilarScores ?? [];
  const overall = content.computed?.overallAverage ?? 0;
  const sugestao = content.computed?.suggestedCiclo;

  return (
    <Document>
      <Page size={A4} style={s.cover}>
        <View>
          <Text style={s.brand}>CORE — BRL LABS</Text>
          <Text style={{ ...s.coverTitle, marginTop: 40 }}>
            Checklist de Maturidade
          </Text>
          <Text style={s.coverSubtitle}>{empresa}</Text>
        </View>
        <View>
          <Text style={s.coverMeta}>Respondido por: {dono}</Text>
          <Text style={s.coverMeta}>Submetido em: {fmtBR(signedAt)}</Text>
        </View>
      </Page>

      <Page size={A4} style={s.page}>
        <Text style={s.h1}>Resultado por pilar</Text>
        <Text style={s.para}>
          Escala Likert 1–5. Scores iguais ou maiores que 4 sem evidência
          documental são automaticamente rebaixados para 3 antes do cálculo
          da média.
        </Text>

        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          {pilarScores.map((p) => (
            <View
              key={p.pilar}
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: COLORS.line,
                padding: 8,
                borderRadius: 4,
              }}
            >
              <Text style={s.h3}>{PILAR_LABELS[p.pilar]}</Text>
              <Text style={{ fontSize: 20, fontWeight: 700 }}>
                {p.answered > 0 ? p.average.toFixed(1) : "—"}
              </Text>
              <Text style={{ fontSize: 9, color: COLORS.light }}>
                {p.answered}/{p.total} respondidas
              </Text>
            </View>
          ))}
        </View>

        {overall > 0 ? (
          <View style={s.callout}>
            <Text style={{ fontWeight: 700 }}>
              Média geral: {overall.toFixed(2)}
            </Text>
            {sugestao ? (
              <Text style={{ marginTop: 2 }}>
                Ciclo de maturidade sugerido:{" "}
                <Text style={{ fontWeight: 700 }}>
                  {CICLO_LABELS[sugestao]}
                </Text>
              </Text>
            ) : null}
          </View>
        ) : null}

        <Text style={s.h2}>Respostas completas</Text>
        {CHECKLIST_MATURIDADE.map((section) => (
          <View
            key={section.pilar}
            style={{ marginTop: 10 }}
            wrap={false}
          >
            <Text style={s.h3}>{PILAR_LABELS[section.pilar]}</Text>
            {section.affirmations.map((aff) => {
              const a = content.answers[aff.id];
              return (
                <View
                  key={aff.id}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    paddingVertical: 3,
                    borderBottomWidth: 0.5,
                    borderBottomColor: COLORS.line,
                  }}
                >
                  <Text style={{ flex: 1, paddingRight: 10 }}>
                    {aff.text}
                  </Text>
                  <Text
                    style={{
                      width: 50,
                      textAlign: "right",
                      fontWeight: 700,
                    }}
                  >
                    {a?.score ?? "—"}
                    {a?.hasEvidence ? " ✓" : ""}
                  </Text>
                </View>
              );
            })}
            {content.pilarJustifications[section.pilar] ? (
              <Text
                style={{
                  fontSize: 9,
                  color: COLORS.med,
                  marginTop: 4,
                  fontStyle: "italic",
                }}
              >
                Observação do dono:{" "}
                {content.pilarJustifications[section.pilar]}
              </Text>
            ) : null}
          </View>
        ))}

        <View style={s.footer} fixed>
          <Text>Checklist de Maturidade · {empresa}</Text>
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
