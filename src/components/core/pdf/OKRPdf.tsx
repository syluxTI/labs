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
import type { OKRReport } from "@/types/core/ai-reports";

/**
 * O modelo destaca em amarelo o rótulo que abre a sugestão de checkpoint
 * ("**Semana 4** — revisar..."). Só divide quando o começo é um rótulo curto,
 * sem pontuação, seguido de travessão — caso contrário sai a linha inteira em
 * texto corrido. Nada do conteúdo muda: o travessão fica no corpo, como no
 * modelo.
 */
function splitRotulo(texto: string): [string, string] | null {
  const m = /^([^.:;,—–]{1,28})(\s*[—–][\s\S]+)$/.exec(texto);
  return m ? [m[1], m[2]] : null;
}

export function OKRPdf({
  report,
  empresa,
}: {
  report: OKRReport;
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
          <Text style={s.coverTitle}>OKR</Text>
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

        <Text style={s.h1}>
          OKR — <Text style={s.h1Accent}>{pilarLabel}</Text>
        </Text>

        <View style={s.h2Row}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Contexto</Text>
        </View>
        <Text style={s.para}>{report.contexto}</Text>

        <View style={s.callout} wrap={false}>
          <Text style={s.eyebrow}>Objetivo</Text>
          <Text style={s.calloutLead}>{report.objetivo.declaracao}</Text>
          <Text style={s.calloutNote}>
            <Text style={s.calloutNoteLabel}>Por que importa: </Text>
            {report.objetivo.por_que_importa}
          </Text>
        </View>

        <View style={{ ...s.h2Row, marginTop: 21 }} minPresenceAhead={90}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Key Results</Text>
        </View>
        {report.key_results.map((kr) => (
          <View key={kr.numero} style={s.cardBordered} wrap={false}>
            <View style={s.krRow}>
              <Text style={s.krLabel}>KR {kr.numero}.</Text>
              <Text style={s.krTitle}>{kr.declaracao}</Text>
            </View>

            <View style={s.miniRow}>
              <View style={s.miniCard}>
                <Text style={s.eyebrowSmall}>Baseline</Text>
                <Text style={s.miniBody}>{kr.baseline}</Text>
              </View>
              <View style={s.miniCard}>
                <Text style={s.eyebrowSmall}>Alvo</Text>
                <Text style={s.miniBody}>{kr.alvo}</Text>
              </View>
              <View style={s.miniCard}>
                <Text style={s.eyebrowSmall}>Prazo</Text>
                <Text style={s.miniBody}>{kr.prazo}</Text>
              </View>
            </View>

            <Text style={s.panelMetaLine}>
              <Text style={s.panelMetaLabel}>Como medir: </Text>
              {kr.como_medir}
            </Text>
            <Text style={{ ...s.panelMetaLine, marginTop: 4 }}>
              <Text style={s.panelMetaLabel}>Risco principal: </Text>
              {kr.risco_principal}
            </Text>
          </View>
        ))}

        <View style={{ ...s.h2Row, marginTop: 21 }} minPresenceAhead={60}>
          <View style={s.h2Bar} />
          <Text style={s.h2}>Dependências</Text>
        </View>
        {report.dependencias.map((d, i) => (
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
          <Text style={s.h2}>Sugestões de checkpoint</Text>
        </View>
        {report.sugestoes_checkpoint.map((c, i) => {
          const partes = splitRotulo(c);
          return (
            <View
              key={i}
              style={{ ...s.bulletRow, marginBottom: 7 }}
              wrap={false}
            >
              <View style={s.bulletGutter}>
                <DocBullet />
              </View>
              <View style={s.bulletBody}>
                <Text style={s.body}>
                  {partes ? (
                    <>
                      <Text style={s.panelLabel}>{partes[0]}</Text>
                      {partes[1]}
                    </>
                  ) : (
                    c
                  )}
                </Text>
              </View>
            </View>
          );
        })}

        <CoreDocFooter
          left={`OKR · ${pilarLabel} · ${empresa}`}
          right={(page, total) => `${page}/${total}`}
        />
      </Page>
    </Document>
  );
}
