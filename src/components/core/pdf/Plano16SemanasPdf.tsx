import { Document, Page, Text, View } from "@react-pdf/renderer";
import {
  A4_DOC,
  CoreDocBackdrop,
  CoreDocFooter,
  CoreDocHeader,
  CoreLockup,
  CoreTagline,
  DOC,
  DocBullet,
  docStyles as s,
  FONT,
} from "./core-doc-base";
import { PILAR_LABELS } from "@/lib/core-methodology";
import type { Plano16SemanasReport } from "@/types/core/ai-reports";

export function Plano16SemanasPdf({
  report,
  empresa,
}: {
  report: Plano16SemanasReport;
  empresa: string;
}) {
  const pilarLabel = PILAR_LABELS[report.pilar];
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
          <Text style={s.coverTitle}>Plano de 16 Semanas</Text>
          <Text style={s.coverSubtitle}>
            {pilarLabel} <Text style={s.dot}>·</Text>{" "}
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

        <Text style={s.h1}>Visão geral</Text>
        <Text style={s.para}>{report.visao_geral}</Text>

        {report.fases.map((fase, fi) => (
          // A fase NÃO quebra página: no modelo "Otimização" e "Consolidação"
          // abrem no meio da página, logo abaixo do callout da fase anterior.
          // O nome da fase e o parágrafo do foco, porém, saem como bloco
          // único: o título nunca fica sozinho no pé da página, longe do
          // texto que ele abre.
          // O recuo do topo é menor na primeira porque ali ela já herda a
          // margem de baixo do parágrafo da visão geral.
          <View key={fi} style={{ marginTop: fi === 0 ? 8 : 19.5 }}>
            <View wrap={false}>
              <Text style={s.h1}>
                {fase.nome}{" "}
                <Text style={s.h1Note}>(semanas {fase.semanas_range})</Text>
              </Text>
              <Text style={s.para}>{fase.foco}</Text>
            </View>

            {fase.semanas.map((sem) => (
              <View key={sem.numero} wrap={false}>
                <Text style={{ ...s.eyebrow, marginTop: 4, marginBottom: 8.4 }}>
                  Semana {sem.numero}
                </Text>
                {sem.acoes.length === 0 ? (
                  <Text
                    style={{ fontSize: 9, color: DOC.meta, paddingLeft: 17 }}
                  >
                    Sem ações programadas.
                  </Text>
                ) : (
                  sem.acoes.map((acao, ai) => (
                    <View
                      key={ai}
                      style={{ ...s.bulletRow, marginBottom: 8.25 }}
                      wrap={false}
                    >
                      <View style={s.bulletGutter}>
                        <DocBullet />
                      </View>
                      <View style={s.bulletBody}>
                        <Text style={s.action}>{acao.texto}</Text>
                        <Text style={s.metaLine}>
                          <Text style={s.metaLabel}>Dono: </Text>
                          {acao.dono} ·{" "}
                          <Text style={s.metaLabel}>Entregável: </Text>
                          {acao.entregavel}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            ))}

            <View
              style={{ ...s.callout, marginTop: 3, paddingVertical: 13.5 }}
              wrap={false}
            >
              <Text style={s.eyebrowSmall}>
                Critério de avanço para próxima fase
              </Text>
              <Text style={s.calloutBody}>{fase.criterio_avanco}</Text>
            </View>
          </View>
        ))}

        <Text style={s.h1} break>
          Riscos principais
        </Text>
        {report.riscos_principais.map((r, i) => (
          <View key={i} style={s.cardBordered} wrap={false}>
            <Text style={s.eyebrowSmall}>{r.fase}</Text>
            <Text style={s.cardTitle}>{r.risco}</Text>
            <Text style={s.panelBody}>
              <Text style={s.panelLabel}>Mitigação: </Text>
              {r.mitigacao}
            </Text>
          </View>
        ))}

        <View style={s.h2Row} minPresenceAhead={60}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Dicas de execução</Text>
        </View>
        {report.dicas_de_execucao.map((d, i) => (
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

        <CoreDocFooter
          left={`Plano 16 Semanas · ${pilarLabel} · ${empresa}`}
          right={(page, total) => `${page}/${total}`}
        />
      </Page>
    </Document>
  );
}
