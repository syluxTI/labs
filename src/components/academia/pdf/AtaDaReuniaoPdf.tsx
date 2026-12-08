import { Document, Page, Text, View } from "@react-pdf/renderer";
import { A4, fmtBR, pdfStyles as s } from "@/components/core/pdf/pdf-base";
import type { AtaConteudo } from "@/hooks/academia/useAcademiaAta";

/**
 * A ata da Academia em PDF.
 *
 * Reaproveita `pdf-base` do CORE — os estilos, a folha A4, o rodapé paginado e
 * o `fmtBR` — que é o alicerce dos outros PDFs do repositório. O que NÃO dá
 * para reaproveitar é o `AtaQuinzenalPdf`: ele tem sete seções de consultoria
 * quinzenal, e os tipos são incompatíveis (lá `participantes` é uma string
 * solta; aqui é lista, e `proximos_passos` tem ação e prazo).
 *
 * Cada seção some quando está vazia, em vez de imprimir um travessão: numa ata
 * de uma página, três títulos seguidos de "—" ocupam mais espaço do que
 * informam.
 */

const ROTULO_DO_TIPO: Record<string, string> = {
  devolutiva: "Devolutiva do diagnóstico",
  conclusao: "Conversa de conclusão",
  cs: "Conversa com a Academia",
};

export function AtaDaReuniaoPdf({
  ata,
  data,
  kind,
  titulo,
  professor,
  aluno,
}: {
  ata: AtaConteudo;
  data: string;
  kind?: string;
  titulo?: string | null;
  professor?: string | null;
  aluno?: string | null;
}) {
  const subtitulo = ROTULO_DO_TIPO[kind ?? ""] ?? titulo ?? "Reunião";
  const passos = ata.proximos_passos ?? [];
  const areas = ata.areas_prioritarias ?? [];
  const participantes = ata.participantes ?? [];

  return (
    <Document>
      <Page size={A4} style={s.page}>
        <Text style={s.brand}>ACADEMIA EMPRESARIAL DO GESTOR — BRL LABS</Text>
        <Text style={s.h1}>{subtitulo}</Text>
        <Text style={s.coverMeta}>
          {fmtBR(data)}
          {professor ? ` · com ${professor}` : ""}
          {aluno ? ` · ${aluno}` : ""}
        </Text>
        <View style={s.hr} />

        {ata.resumo ? (
          <>
            <Text style={s.h3}>Resumo</Text>
            <Text style={s.para}>{ata.resumo}</Text>
          </>
        ) : null}

        {areas.length > 0 ? (
          <>
            <Text style={s.h3}>Áreas prioritárias</Text>
            {areas.map((a, i) => (
              <View key={i} style={s.bulletRow}>
                <Text style={s.bulletDot}>{i + 1}.</Text>
                <Text style={s.bulletText}>{a}</Text>
              </View>
            ))}
          </>
        ) : null}

        {passos.length > 0 ? (
          <>
            <Text style={s.h3}>Combinados</Text>
            {passos.map((p, i) => (
              <View key={i} style={s.bulletRow}>
                <Text style={s.bulletDot}>•</Text>
                <Text style={s.bulletText}>
                  {p.acao}
                  {p.prazo ? ` — ${p.prazo}` : ""}
                </Text>
              </View>
            ))}
          </>
        ) : null}

        {participantes.length > 0 ? (
          <>
            <View style={s.hr} />
            <Text style={s.h3}>Participaram</Text>
            <Text style={s.para}>{participantes.join(", ")}</Text>
          </>
        ) : null}

        <View style={s.footer} fixed>
          <Text>Academia Empresarial do Gestor</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber}/${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
