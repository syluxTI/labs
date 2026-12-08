import { Document, Page, Text, View } from "@react-pdf/renderer";
import {
  A4_DOC,
  CoreDocBackdrop,
  CoreDocFooter,
  CoreDocHeader,
  CoreLockup,
  CoreTagline,
  DOC,
  DocBadge,
  DocBullet,
  docStyles as s,
  FONT,
} from "./core-doc-base";
import { PILAR_LABELS } from "@/lib/core-methodology";
import type { MapaDecisaoReport } from "@/types/core/ai-reports";

/**
 * Larguras das seis colunas da tabela de hipóteses, em % da faixa de conteúdo
 * (493,5pt). Saíram das bordas de célula do modelo: 21,75 / 60,75 / 307,5 /
 * 30,75 / 36,75 / 36pt. As numéricas vão centralizadas — cabeçalho incluído,
 * que no HTML do modelo ficou alinhado à esquerda por herança.
 */
const COL = {
  rank: { width: "4.4%", textAlign: "center" as const },
  pilar: { width: "12.3%" },
  hipotese: { width: "62.4%" },
  impacto: { width: "6.2%", textAlign: "center" as const },
  viabilidade: { width: "7.4%", textAlign: "center" as const },
  prioridade: { width: "7.3%" },
};

export function MapaDecisaoPdf({
  report,
  empresa,
}: {
  report: MapaDecisaoReport;
  empresa: string;
}) {
  return (
    <Document>
      <Page size={A4_DOC} style={{ ...s.cover, fontFamily: FONT() }}>
        <CoreDocBackdrop />
        <View style={s.coverLockup}>
          <CoreLockup width={134.25} />
        </View>
        <Text style={{ ...s.brandMark, ...s.coverBrand }}>CORE — BRL LABS</Text>

        <View style={s.coverTitleBlock}>
          <View style={s.coverDash} />
          <Text style={s.coverTitle}>Mapa de Decisão</Text>
          <Text style={s.coverSubtitle}>{report.capa.empresa ?? empresa}</Text>
        </View>

        <View style={s.coverFoot}>
          <View>
            {report.capa.consultor ? (
              <Text style={s.coverMetaLine}>
                <Text style={s.coverMetaLabel}>Consultor: </Text>
                {report.capa.consultor}
              </Text>
            ) : null}
            <Text style={s.coverMetaLine}>
              <Text style={s.coverMetaLabel}>Emitido em: </Text>
              {report.capa.data}
            </Text>
          </View>
          <CoreTagline />
        </View>
      </Page>

      <Page size={A4_DOC} style={{ ...s.page, fontFamily: FONT() }}>
        <CoreDocBackdrop />
        <CoreDocHeader />

        <Text style={s.h1}>Contexto</Text>
        <Text style={s.para}>{report.contexto}</Text>

        <View style={{ ...s.h2Row, marginTop: 21 }} minPresenceAhead={80}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Hipóteses priorizadas</Text>
        </View>
        <View style={s.tableHead} minPresenceAhead={60}>
          <Text style={{ ...s.tableHeadCell, ...COL.rank }}>#</Text>
          <Text style={{ ...s.tableHeadCell, ...COL.pilar }}>Pilar</Text>
          <Text style={{ ...s.tableHeadCell, ...COL.hipotese }}>Hipótese</Text>
          <Text style={{ ...s.tableHeadCell, ...COL.impacto }}>Imp</Text>
          <Text style={{ ...s.tableHeadCell, ...COL.viabilidade }}>Viab</Text>
          <Text
            style={{
              ...s.tableHeadCell,
              ...COL.prioridade,
              textAlign: "center",
            }}
          >
            Prio
          </Text>
        </View>
        {report.hipoteses_priorizadas.map((h, i) => (
          <View
            key={h.ranking}
            style={
              i % 2 === 1 ? { ...s.tableRow, ...s.tableRowAlt } : s.tableRow
            }
            wrap={false}
          >
            <Text style={{ ...s.tableCellStrong, ...COL.rank }}>
              {h.ranking}
            </Text>
            <Text style={{ ...s.tableCellStrong, ...COL.pilar }}>
              {PILAR_LABELS[h.pilar]}
            </Text>
            <Text style={{ ...s.tableCell, ...COL.hipotese }}>
              {h.titulo} — {h.comentario_consultor}
            </Text>
            <Text style={{ ...s.tableCellStrong, ...COL.impacto }}>
              {h.impact_score}
            </Text>
            <Text style={{ ...s.tableCellStrong, ...COL.viabilidade }}>
              {h.viability_score}
            </Text>
            <View style={{ ...s.tableCellBadge, ...COL.prioridade }}>
              <DocBadge>{h.real_priority}</DocBadge>
            </View>
          </View>
        ))}

        <View style={{ ...s.h2Row, marginTop: 24 }} minPresenceAhead={100}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Decisão estratégica</Text>
        </View>
        <View style={s.cardRow} wrap={false}>
          <View style={s.cardStat}>
            <Text style={s.cardStatLabel}>Pilar principal</Text>
            <Text style={s.cardStatValue}>
              {PILAR_LABELS[report.decisao.pilar_principal]}
            </Text>
          </View>
          {report.decisao.pilar_secundario ? (
            <View style={s.cardStat}>
              <Text style={s.cardStatLabel}>Pilar secundário</Text>
              <Text style={s.cardStatValue}>
                {PILAR_LABELS[report.decisao.pilar_secundario]}
              </Text>
            </View>
          ) : (
            <View style={s.cardStat}>
              <Text style={s.cardStatLabel}>Pilar secundário</Text>
              <Text style={{ ...s.miniBody, marginTop: 5 }}>
                Foco em pilar único — nenhum secundário ultrapassou o threshold.
              </Text>
            </View>
          )}
        </View>

        <Text style={{ ...s.eyebrow, marginTop: 21 }} minPresenceAhead={50}>
          Justificativa
        </Text>
        <Text style={{ ...s.para, marginTop: 10.5 }}>
          {report.decisao.justificativa}
        </Text>

        <Text style={{ ...s.eyebrow, marginTop: 18 }} minPresenceAhead={50}>
          Riscos
        </Text>
        <View style={{ marginTop: 10.5 }}>
          {report.decisao.riscos.map((r, i) => (
            <View
              key={i}
              style={{ ...s.bulletRow, marginBottom: 7 }}
              wrap={false}
            >
              <View style={s.bulletGutter}>
                <DocBullet />
              </View>
              <View style={s.bulletBody}>
                <Text style={s.body}>{r}</Text>
              </View>
            </View>
          ))}
        </View>

        <Text style={{ ...s.eyebrow, marginTop: 18 }} minPresenceAhead={50}>
          Próximos 30 dias
        </Text>
        <View style={{ marginTop: 10.5 }}>
          {report.decisao.proximos_30_dias.map((p, i) => (
            <View
              key={i}
              style={{ ...s.bulletRow, marginBottom: 7 }}
              wrap={false}
            >
              <View style={s.bulletGutter}>
                <DocBullet />
              </View>
              <View style={s.bulletBody}>
                <Text style={s.body}>{p}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={{ ...s.h2Row, marginTop: 24 }} minPresenceAhead={60}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Ownership</Text>
        </View>
        {report.ownership.map((o, i) => (
          <Text key={i} style={{ ...s.body, marginBottom: 6 }}>
            <Text style={s.panelLabel}>{PILAR_LABELS[o.pilar]}: </Text>
            <Text style={{ color: DOC.white }}>
              {o.responsavel_nome}
              {o.cargo ? ` — ${o.cargo}` : ""}
            </Text>
          </Text>
        ))}

        <View style={{ ...s.h2Row, marginTop: 24 }} minPresenceAhead={100}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Compromissos das partes</Text>
        </View>
        <View style={s.callout}>
          <Text style={s.eyebrow}>CORE / BRL Labs se compromete a</Text>
          <View style={{ marginTop: 10.5 }}>
            {report.compromissos_das_partes.core.map((c, i) => (
              <View
                key={i}
                style={{ ...s.bulletRow, marginBottom: 7 }}
                wrap={false}
              >
                <View style={s.bulletGutter}>
                  <DocBullet />
                </View>
                <View style={s.bulletBody}>
                  <Text style={s.body}>{c}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
        <View style={s.callout}>
          <Text style={s.eyebrow}>Cliente se compromete a</Text>
          <View style={{ marginTop: 10.5 }}>
            {report.compromissos_das_partes.cliente.map((c, i) => (
              <View
                key={i}
                style={{ ...s.bulletRow, marginBottom: 7 }}
                wrap={false}
              >
                <View style={s.bulletGutter}>
                  <DocBullet />
                </View>
                <View style={s.bulletBody}>
                  <Text style={s.body}>{c}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <CoreDocFooter
          left={`Mapa de Decisão · ${empresa}`}
          right={(page, total) => `${page}/${total}`}
        />
      </Page>
    </Document>
  );
}
