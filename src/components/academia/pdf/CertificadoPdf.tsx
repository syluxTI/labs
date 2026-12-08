import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { fmtBR } from "@/components/core/pdf/pdf-base";

/**
 * Certificado de conclusão da Academia do Gestor.
 *
 * Paisagem, ao contrário de todos os outros PDFs do repositório — certificado
 * se emoldura na horizontal, e este é para ser impresso.
 *
 * As cores estão em hex e não em token: `@react-pdf` renderiza fora do DOM e
 * não enxerga variável CSS nem classe do Tailwind. Mesmo motivo do
 * `marca.ts` do confete.
 *
 * Expectativa honesta sobre o acabamento: `@react-pdf` não tem gradiente,
 * sombra nem tipografia decorativa. Isto é um documento sóbrio com moldura e
 * logo. Um certificado ornamentado de verdade pede um PNG de fundo desenhado
 * por alguém de design, com o texto por cima — caminho viável, mas que ninguém
 * no repositório percorreu ainda.
 */

/** A4 deitado. */
export const A4_PAISAGEM: [number, number] = [841.89, 595.28];

const VERDE = "#233f26";
const CINZA = "#686868";
const ESCURO = "#2b2b2b";

export interface CertificadoPdfProps {
  alunoNome: string;
  empresa: string | null;
  concluidoEm: string;
  modulosAprovados: number;
  /** Código curto para conferir o impresso contra a plataforma. */
  codigo: string;
  /** Logo em data URI ou caminho — resolvido por quem chama. */
  logoSrc?: string;
}

export function CertificadoPdf({
  alunoNome,
  empresa,
  concluidoEm,
  modulosAprovados,
  codigo,
  logoSrc,
}: CertificadoPdfProps) {
  return (
    <Document>
      <Page size={A4_PAISAGEM} style={{ padding: 0, backgroundColor: "#ffffff" }}>
        {/* Moldura: dois retângulos, porque `border` do @react-pdf não aceita
            estilo duplo. */}
        <View
          style={{
            position: "absolute",
            top: 24,
            left: 24,
            right: 24,
            bottom: 24,
            borderWidth: 2,
            borderColor: VERDE,
          }}
        />
        <View
          style={{
            position: "absolute",
            top: 32,
            left: 32,
            right: 32,
            bottom: 32,
            borderWidth: 0.5,
            borderColor: VERDE,
          }}
        />

        <View
          style={{
            flex: 1,
            paddingHorizontal: 80,
            paddingVertical: 60,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ alignItems: "center" }}>
            {logoSrc ? (
              <Image src={logoSrc} style={{ height: 46, marginBottom: 8 }} />
            ) : (
              <Text style={{ fontSize: 11, letterSpacing: 2, color: VERDE }}>
                ACADEMIA EMPRESARIAL DO GESTOR
              </Text>
            )}
            <Text style={{ fontSize: 9, letterSpacing: 3, color: CINZA, marginTop: 6 }}>
              BRL EDUCAÇÃO
            </Text>
          </View>

          <View style={{ alignItems: "center" }}>
            <Text style={{ fontSize: 13, color: CINZA, letterSpacing: 1 }}>CERTIFICADO</Text>
            <Text style={{ fontSize: 10, color: CINZA, marginTop: 10 }}>Certificamos que</Text>
            <Text
              style={{
                fontSize: 28,
                color: ESCURO,
                marginTop: 10,
                textAlign: "center",
              }}
            >
              {alunoNome}
            </Text>
            {empresa && (
              <Text style={{ fontSize: 11, color: CINZA, marginTop: 6 }}>{empresa}</Text>
            )}
            <Text
              style={{
                fontSize: 11,
                color: ESCURO,
                marginTop: 18,
                textAlign: "center",
                lineHeight: 1.6,
                maxWidth: 520,
              }}
            >
              concluiu o programa da Academia Empresarial do Gestor, com aprovação em{" "}
              {modulosAprovados}{" "}
              {modulosAprovados === 1 ? "módulo" : "módulos"} e participação nas reuniões de
              devolutiva e de conclusão com o consultor.
            </Text>
          </View>

          <View style={{ width: "100%", alignItems: "center" }}>
            <View
              style={{ width: 220, borderTopWidth: 0.5, borderTopColor: CINZA, marginBottom: 6 }}
            />
            <Text style={{ fontSize: 9, color: CINZA }}>BRL Educação</Text>
            <Text style={{ fontSize: 8, color: CINZA, marginTop: 14 }}>
              Concluído em {fmtBR(concluidoEm)} · Código {codigo}
            </Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
