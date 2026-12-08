import { Document, Page, Text, View, pdf } from "@react-pdf/renderer";
import { NIVEL_LABELS, type NivelMaturidade, type RelatorioAcademia } from "@/types/academia-relatorio";

/**
 * O relatório do diagnóstico, em PDF.
 *
 * Segue a estrutura do `DevolutivaPdf` do Vanguard — capa escura com a nota,
 * seções com faixa de título, barras de nota, cartões de ponto crítico — em
 * quatro páginas em vez de treze, e no verde da Academia em vez do bordô.
 *
 * As cores estão em hex, e não em token do Tailwind, pelo mesmo motivo do
 * `CertificadoPdf`: `@react-pdf` renderiza fora do DOM e não enxerga variável
 * CSS. Os valores abaixo são os mesmos do tema da Academia em `index.css`.
 *
 * Sobre acabamento, a expectativa honesta é a mesma do certificado: `@react-pdf`
 * não faz gradiente nem sombra. O que dá para fazer bem é hierarquia, respiro e
 * cor sólida — e é o que está aqui.
 */

const VERDE = "#233f26";
const VERDE_CLARO = "#e8f0e9";
const VERDE_MEDIO = "#46914d";
const CINZA = "#686868";
const ESCURO = "#2b2b2b";
const BORDA = "#e0e0e0";
const FUNDO = "#f7f9f7";
const BRANCO = "#ffffff";

/** Cor por faixa. Crítico e frágil ganham peso; o resto recua. */
const COR_NIVEL: Record<NivelMaturidade, string> = {
  critico: "#8a2b2b",
  fragil: "#b06d1f",
  em_desenvolvimento: VERDE_MEDIO,
  estruturado: VERDE,
};

/**
 * Rodapé com o número REAL da página.
 *
 * Era um número fixo passado por prop, e a conta não fechava: quando o conteúdo
 * de uma página transbordava, a página nova herdava o mesmo rodapé `fixed` e o
 * PDF saía com duas páginas numeradas "2". O `render` do @react-pdf resolve
 * porque recebe a paginação já calculada.
 */
function Rodape() {
  return (
    <View
      style={{
        position: "absolute",
        bottom: 24,
        left: 40,
        right: 40,
        flexDirection: "row",
        justifyContent: "space-between",
      }}
      fixed
    >
      <Text style={{ fontSize: 8, color: CINZA }}>
        Academia Empresarial do Gestor · BRL Educação
      </Text>
      <Text
        style={{ fontSize: 8, color: CINZA }}
        render={({ pageNumber }) => String(pageNumber)}
      />
    </View>
  );
}

function TituloSecao({ texto }: { texto: string }) {
  return (
    <View style={{ marginBottom: 14, borderBottomWidth: 2, borderBottomColor: VERDE, paddingBottom: 6 }}>
      <Text style={{ fontSize: 15, color: VERDE, fontWeight: 700 }}>{texto}</Text>
    </View>
  );
}

/** Barra de nota: o número diz, a barra mostra — como na trilha. */
function BarraNota({ nota, cor }: { nota: number; cor: string }) {
  const largura = Math.max(0, Math.min(100, (nota / 5) * 100));
  return (
    <View style={{ height: 6, backgroundColor: BORDA, borderRadius: 3, width: 120 }}>
      <View style={{ height: 6, width: `${largura}%`, backgroundColor: cor, borderRadius: 3 }} />
    </View>
  );
}

export function RelatorioDiagnosticoPdfDoc({ relatorio }: { relatorio: RelatorioAcademia }) {
  const { capa, resumo_executivo, ranking_pilares, pontos_criticos, proximos_passos } = relatorio;

  return (
    <Document>
      {/* Capa */}
      <Page size="A4" style={{ padding: 0, backgroundColor: BRANCO }}>
        <View style={{ backgroundColor: VERDE, padding: 40, height: 300 }}>
          <Text style={{ fontSize: 9, color: "#a8c0aa", letterSpacing: 2, marginBottom: 10 }}>
            ACADEMIA EMPRESARIAL DO GESTOR
          </Text>
          <Text style={{ fontSize: 26, color: BRANCO, fontWeight: 700, marginBottom: 6 }}>
            Diagnóstico da sua empresa
          </Text>
          <Text style={{ fontSize: 13, color: "#c9dccb" }}>{capa.empresa}</Text>
          <Text style={{ fontSize: 10, color: "#a8c0aa", marginTop: 4 }}>
            {capa.aluno} · {capa.data}
          </Text>
        </View>

        <View style={{ padding: 40, alignItems: "center", marginTop: 40 }}>
          <Text style={{ fontSize: 10, color: CINZA, letterSpacing: 1 }}>NOTA GERAL</Text>
          <Text style={{ fontSize: 58, color: VERDE, fontWeight: 700, marginTop: 6 }}>
            {capa.nota_geral.toFixed(1).replace(".", ",")}
          </Text>
          <Text style={{ fontSize: 11, color: CINZA }}>de 5,0</Text>
          <View
            style={{
              marginTop: 14,
              backgroundColor: COR_NIVEL[capa.nivel_geral],
              paddingVertical: 6,
              paddingHorizontal: 16,
              borderRadius: 12,
            }}
          >
            <Text style={{ fontSize: 11, color: BRANCO, fontWeight: 700 }}>
              {NIVEL_LABELS[capa.nivel_geral]}
            </Text>
          </View>
          <Text
            style={{
              fontSize: 9,
              color: CINZA,
              marginTop: 30,
              textAlign: "center",
              maxWidth: 340,
              lineHeight: 1.5,
            }}
          >
            Este relatório foi escrito a partir das suas respostas e revisado por um consultor
            da BRL antes de chegar até você.
          </Text>
        </View>
        <Rodape />
      </Page>

      {/* Resumo + ranking */}
      <Page size="A4" style={{ padding: 40, backgroundColor: BRANCO }}>
        <TituloSecao texto={resumo_executivo.titulo} />
        <Text style={{ fontSize: 10, color: ESCURO, lineHeight: 1.6, marginBottom: 16 }}>
          {resumo_executivo.texto}
        </Text>

        {resumo_executivo.pontos_chave.map((ponto, i) => (
          <View key={i} style={{ flexDirection: "row", marginBottom: 8 }}>
            <View
              style={{
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: VERDE_CLARO,
                alignItems: "center",
                justifyContent: "center",
                marginRight: 8,
              }}
            >
              <Text style={{ fontSize: 9, color: VERDE, fontWeight: 700 }}>{i + 1}</Text>
            </View>
            <Text style={{ fontSize: 10, color: ESCURO, flex: 1, lineHeight: 1.5 }}>{ponto}</Text>
          </View>
        ))}

        <Rodape />
      </Page>

      {/* Ranking em página própria. Junto do resumo ele transbordava: cinco
          pilares com leitura passam do fim da folha, e o que sobrava empurrava
          a caixa do insight para uma página quase vazia. */}
      <Page size="A4" style={{ padding: 40, backgroundColor: BRANCO }}>
        <View>
          <TituloSecao texto={ranking_pilares.titulo} />
          {ranking_pilares.pilares.map((p) => (
            <View
              key={p.nome}
              // Uma linha de pilar partida entre páginas separa o nome da nota.
              wrap={false}
              style={{
                marginBottom: 10,
                padding: 10,
                backgroundColor: FUNDO,
                borderLeftWidth: 3,
                borderLeftColor: COR_NIVEL[p.nivel],
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 11, color: ESCURO, fontWeight: 700 }}>{p.nome}</Text>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <BarraNota nota={p.nota} cor={COR_NIVEL[p.nivel]} />
                  <Text style={{ fontSize: 11, color: COR_NIVEL[p.nivel], fontWeight: 700, marginLeft: 8, width: 24 }}>
                    {p.nota.toFixed(1).replace(".", ",")}
                  </Text>
                </View>
              </View>
              {!!p.leitura && (
                <Text style={{ fontSize: 9, color: CINZA, marginTop: 5, lineHeight: 1.5 }}>
                  {p.leitura}
                </Text>
              )}
            </View>
          ))}

          {/* Foi esta caixa que partiu no primeiro PDF: metade vazia no fim de
              uma página, o texto sozinho na seguinte. */}
          <View wrap={false} style={{ marginTop: 10, padding: 12, backgroundColor: VERDE_CLARO }}>
            <Text style={{ fontSize: 10, color: VERDE, lineHeight: 1.5 }}>
              {ranking_pilares.insight}
            </Text>
          </View>
        </View>
        <Rodape />
      </Page>

      {/* Pontos críticos */}
      <Page size="A4" style={{ padding: 40, backgroundColor: BRANCO }}>
        <TituloSecao texto={pontos_criticos.titulo} />
        {pontos_criticos.pontos.map((ponto, i) => (
          <View
            key={i}
            style={{
              marginBottom: 14,
              borderWidth: 1,
              borderColor: BORDA,
              borderRadius: 4,
              padding: 14,
            }}
            wrap={false}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
              <Text style={{ fontSize: 12, color: ESCURO, fontWeight: 700, flex: 1 }}>
                {ponto.titulo}
              </Text>
              <Text style={{ fontSize: 8, color: CINZA }}>{ponto.pilar}</Text>
            </View>
            <Text style={{ fontSize: 10, color: ESCURO, lineHeight: 1.55, marginBottom: 8 }}>
              {ponto.descricao}
            </Text>
            <View style={{ backgroundColor: FUNDO, padding: 10, borderLeftWidth: 3, borderLeftColor: VERDE_MEDIO }}>
              <Text style={{ fontSize: 8, color: VERDE, letterSpacing: 1, marginBottom: 3 }}>
                POR ONDE COMEÇAR
              </Text>
              <Text style={{ fontSize: 10, color: ESCURO, lineHeight: 1.5 }}>
                {ponto.recomendacao}
              </Text>
            </View>
          </View>
        ))}
        <Rodape />
      </Page>

      {/* Próximos passos */}
      <Page size="A4" style={{ padding: 40, backgroundColor: BRANCO }}>
        <TituloSecao texto={proximos_passos.titulo} />
        <Text style={{ fontSize: 10, color: ESCURO, lineHeight: 1.6, marginBottom: 18 }}>
          {proximos_passos.texto}
        </Text>

        {proximos_passos.passos.map((passo, i) => (
          <View key={i} style={{ flexDirection: "row", marginBottom: 12, alignItems: "flex-start" }}>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: VERDE,
                alignItems: "center",
                justifyContent: "center",
                marginRight: 10,
              }}
            >
              <Text style={{ fontSize: 10, color: BRANCO, fontWeight: 700 }}>{i + 1}</Text>
            </View>
            <Text style={{ fontSize: 11, color: ESCURO, flex: 1, lineHeight: 1.5, paddingTop: 4 }}>
              {passo}
            </Text>
          </View>
        ))}

       
        <Rodape />
      </Page>
    </Document>
  );
}

/** Gera e baixa. O nome do arquivo leva a empresa, para não virar "download.pdf". */
export async function baixarRelatorioDiagnosticoPdf(relatorio: RelatorioAcademia) {
  const blob = await pdf(<RelatorioDiagnosticoPdfDoc relatorio={relatorio} />).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const empresa = relatorio.capa.empresa.replace(/\s+/g, "-").toLowerCase();
  link.download = `diagnostico-${empresa}-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
