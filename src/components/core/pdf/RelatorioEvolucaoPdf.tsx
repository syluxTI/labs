import { Document, Page, Text, View } from "@react-pdf/renderer";
import {
  A4_DOC,
  CoreDocBackdrop,
  CoreDocFooter,
  CoreDocHeader,
  CoreLockup,
  CoreTagline,
  DocBullet,
  docStyles as s,
  FONT,
} from "./core-doc-base";
import { PILAR_LABELS } from "@/lib/core-methodology";
import type { RelatorioEvolucaoReport } from "@/types/core/ai-reports";

/**
 * Larguras das cinco colunas da ficha de KPIs, em % da faixa de conteúdo
 * (493,5pt). Saíram das bordas de célula do modelo: 206,25 / 85,5 / 77,25 /
 * 56,25 / 68,25pt. "Atual" e "Alvo" vão em branco e negrito, como no modelo.
 */
const COL = {
  kpi: { width: "41.8%" },
  baseline: { width: "17.3%" },
  atual: { width: "15.7%" },
  alvo: { width: "11.4%" },
  tendencia: { width: "13.8%" },
};

export function RelatorioEvolucaoPdf({
  report,
  empresa,
}: {
  report: RelatorioEvolucaoReport;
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
          <Text style={s.coverTitle}>Relatório de Evolução</Text>
          <Text style={s.coverSubtitle}>
            {report.mes_referencia} <Text style={s.dot}>·</Text>{" "}
            {report.capa.empresa ?? empresa}
          </Text>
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

        <Text style={s.h1}>Resumo executivo</Text>
        <Text style={s.para}>{report.resumo_executivo}</Text>

        <View style={{ ...s.h2Row, marginTop: 21 }} minPresenceAhead={80}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Progresso por pilar</Text>
        </View>
        {report.progresso_por_pilar.map((p) => (
          // O bloco do pilar PODE quebrar entre páginas (é o que o modelo faz);
          // o que não quebra é cada linha da ficha e a fila de contadores.
          <View key={p.pilar} style={{ marginBottom: 18 }}>
            <Text style={s.eyebrow} minPresenceAhead={70}>
              {PILAR_LABELS[p.pilar]}
            </Text>
            <Text style={{ ...s.para, marginTop: 10.5 }}>{p.resumo}</Text>

            <View style={s.tableHead} minPresenceAhead={50}>
              <Text style={{ ...s.tableHeadCell, ...COL.kpi }}>KPI</Text>
              <Text style={{ ...s.tableHeadCell, ...COL.baseline }}>
                Baseline
              </Text>
              <Text style={{ ...s.tableHeadCell, ...COL.atual }}>Atual</Text>
              <Text style={{ ...s.tableHeadCell, ...COL.alvo }}>Alvo</Text>
              <Text style={{ ...s.tableHeadCell, ...COL.tendencia }}>
                Tendência
              </Text>
            </View>
            {p.kpis.map((k, i) => (
              <View
                key={i}
                style={
                  i % 2 === 1 ? { ...s.tableRow, ...s.tableRowAlt } : s.tableRow
                }
                wrap={false}
              >
                <Text style={{ ...s.tableCell, ...COL.kpi }}>{k.nome}</Text>
                <Text style={{ ...s.tableCell, ...COL.baseline }}>
                  {k.baseline}
                </Text>
                <Text style={{ ...s.tableCellStrong, ...COL.atual }}>
                  {k.valor_atual}
                </Text>
                <Text style={{ ...s.tableCellStrong, ...COL.alvo }}>
                  {k.alvo}
                </Text>
                <Text style={{ ...s.tableCell, ...COL.tendencia }}>
                  {k.tendencia}
                </Text>
              </View>
            ))}

            <View style={{ ...s.cardRow, marginTop: 15 }} wrap={false}>
              <View style={s.cardCount}>
                <Text style={s.cardCountLabel}>Concluídas:</Text>
                <Text style={s.cardCountValue}>{p.acoes_concluidas}</Text>
              </View>
              <View style={s.cardCount}>
                <Text style={s.cardCountLabel}>Pendentes:</Text>
                <Text style={s.cardCountValue}>{p.acoes_pendentes}</Text>
              </View>
              <View style={s.cardCount}>
                <Text style={s.cardCountLabel}>Atrasadas:</Text>
                <Text style={s.cardCountValue}>{p.acoes_atrasadas}</Text>
              </View>
            </View>
          </View>
        ))}

        <View style={{ ...s.h2Row, marginTop: 6 }} minPresenceAhead={60}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Pontos de atenção</Text>
        </View>
        {report.pontos_de_atencao.map((pt, i) => (
          <View
            key={i}
            style={{ ...s.bulletRow, marginBottom: 7 }}
            wrap={false}
          >
            <View style={s.bulletGutter}>
              <DocBullet />
            </View>
            <View style={s.bulletBody}>
              <Text style={s.body}>{pt}</Text>
            </View>
          </View>
        ))}

        <View style={{ ...s.h2Row, marginTop: 21 }} minPresenceAhead={60}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Decisões do período</Text>
        </View>
        {report.decisoes_do_periodo.map((d, i) => (
          <View
            key={i}
            style={{ ...s.bulletRow, marginBottom: 7 }}
            wrap={false}
          >
            <View style={s.bulletGutter}>
              <DocBullet />
            </View>
            <View style={s.bulletBody}>
              <Text style={s.body}>{d}</Text>
            </View>
          </View>
        ))}

        <View style={{ ...s.h2Row, marginTop: 21 }} minPresenceAhead={60}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Agenda das próximas semanas</Text>
        </View>
        {report.agenda_proximas_semanas.map((a, i) => (
          <View
            key={i}
            style={{ ...s.bulletRow, marginBottom: 7 }}
            wrap={false}
          >
            <View style={s.bulletGutter}>
              <DocBullet />
            </View>
            <View style={s.bulletBody}>
              <Text style={s.body}>{a}</Text>
            </View>
          </View>
        ))}

        <CoreDocFooter
          left={`Relatório de Evolução · ${empresa}`}
          right={(page, total) => `${page}/${total}`}
        />
      </Page>
    </Document>
  );
}
