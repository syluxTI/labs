/**
 * Diagnóstico Estrutural — Relatório de Inteligência (deck 16:9, 14 slides —
 * 13 quando o ciclo não tem a Matriz de Validação da Imersão).
 *
 * Réplica do modelo docs/core/tech_distribuidora_slides_okr_cronograma na
 * marca CORE: fundo claro, título pesado, amarelo como único acento.
 *
 * DE ONDE VEM CADA COISA:
 *   • prosa e estimativas → `DiagnosticoEstruturalReport` (wrapper v2), gerado
 *     e VALIDADO pela edge function (zod + reparo; nunca chega quebrado aqui).
 *   • todo score/decisão → `DiagnosticoDocumentoVM` (banco): Índice CORE, nota
 *     por pilar, papel no ciclo, classificação.
 *   • matriz de validação → o MESMO artifact `matriz_validacao` que a tela de
 *     Imersão › Análise do cliente mostra, resumido aqui para caber no slide.
 *
 * FORA DO DECK (set/2026): "Mapa de perdas" e "Prioridade e foco do ciclo"
 * saíram do documento. A edge function continua gerando `mapa_perdas` e
 * `prioridade_foco` no artifact (e o seed do editor do consultor ainda usa o
 * mapa de perdas) — aqui eles simplesmente não são lidos nem montados. Voltar
 * a imprimi-los é reintroduzir os dois slides; o dado nunca deixou de existir.
 *
 * Relatório v1 (formato A4 antigo) → página única pedindo regeração, em vez
 * de um deck quebrado.
 */
import { Document, Image, Line, Page, Svg, Text, View } from "@react-pdf/renderer";
import {
  BoldTerms,
  NumbersBold,
  C,
  CORE_CUBO,
  CORE_LOGO,
  d,
  FONT,
  PAGE_16_9,
  SlideFooter,
} from "./core-deck-base";
import { GanttChart } from "./core-deck-charts";
import {
  isDiagnosticoDeckReport,
  objetivosDoOkr,
  type DiagnosticoEstruturalReport,
} from "@/types/core/ai-reports";
import type { DiagnosticoDocumentoVM } from "@/lib/core/diagnostico-documento";

const PILAR_LABEL: Record<string, string> = {
  receita: "Receita",
  operacao: "Operação",
  pessoas: "Pessoas",
  gestao: "Gestão",
  financeiro: "Financeiro",
};

/**
 * Matriz de Validação — classificação de cada área, com o mesmo vocabulário e
 * as mesmas cores da tela de Imersão › Análise do cliente (`ImersaoPage`) e do
 * `TONE_HEX` dos demais PDFs do CORE. Hex porque o @react-pdf não entende
 * variável CSS nem classe Tailwind.
 */
const VALIDACAO_CLASSIF: Record<
  string,
  { label: string; plural: string; cor: string }
> = {
  problema_real: {
    label: "Problema real",
    plural: "problemas reais",
    cor: "#B91C1C",
  },
  risco_alto: { label: "Risco alto", plural: "riscos altos", cor: "#B45309" },
  saudavel: { label: "Saudável", plural: "saudáveis", cor: "#15803D" },
};

/** Ordem de leitura do slide: o que dói primeiro. */
const VALIDACAO_ORDEM: Record<string, number> = {
  problema_real: 0,
  risco_alto: 1,
  saudavel: 2,
};

/**
 * Quantas áreas cabem no slide. O deck é `wrap={false}`: o que passa da altura
 * é CORTADO, não paginado — então o corte é explícito aqui, e o rodapé do
 * slide diz quantas áreas ficaram de fora.
 */
const VALIDACAO_MAX_LINHAS = 5;

/** Estágios do sistema (rodapé do slide 11) — vocabulário do próprio CORE. */
const ESTAGIOS = [
  { nome: "Travado", desc: "empresa reativa e travada" },
  { nome: "Instável", desc: "crescimento inconsistente" },
  { nome: "Estruturando", desc: "operação previsível" },
  { nome: "Escalável", desc: "crescimento sustentável" },
] as const;

// ── Blocos de layout ──────────────────────────────────────

function Slide({
  empresa,
  variant = "cream",
  children,
}: {
  empresa: string;
  variant?: "cream" | "card" | "white";
  children: React.ReactNode;
}) {
  return (
    <Page
      size={PAGE_16_9}
      wrap={false}
      style={{
        ...d.page,
        fontFamily: FONT(),
        backgroundColor: variant === "white" ? C.card : C.bg,
      }}
    >
      {variant === "card" ? <View style={d.cardPanel} /> : null}
      <View
        style={{
          ...d.content,
          ...(variant === "card"
            ? { paddingHorizontal: 58, paddingTop: 36 }
            : null),
        }}
      >
        {children}
      </View>
      <SlideFooter empresa={empresa} />
    </Page>
  );
}

function Dash() {
  return <View style={d.dash} />;
}

/**
 * Encurta um texto da matriz preservando a palavra inteira. A Imersão escreve
 * livre (a tela rola, o slide não), e uma célula de 4 linhas empurra a tabela
 * para fora da página.
 */
function resumir(texto: string | null | undefined, max: number): string {
  const limpo = (texto ?? "").trim().replace(/\s+/g, " ");
  if (limpo.length <= max) return limpo;
  const corte = limpo.slice(0, max);
  const espaco = corte.lastIndexOf(" ");
  const base = espaco > max * 0.6 ? corte.slice(0, espaco) : corte;
  return `${base.replace(/[.,;:—-]+$/, "")}…`;
}

function Eyebrow({ children }: { children: string }) {
  return <Text style={d.eyebrow}>{children}</Text>;
}

function SlideTitle({
  children,
  size = 21,
}: {
  children: string;
  size?: number;
}) {
  return <Text style={{ ...d.title, fontSize: size }}>{children}</Text>;
}

/** "SCORE CORE" + número grande amarelo (usado nos slides de pilar). */
function ScoreBadge({ nota }: { nota: number | null }) {
  if (nota === null) return null;
  return (
    <View style={{ alignItems: "flex-end" }}>
      <Text
        style={{
          fontSize: 6,
          letterSpacing: 1.4,
          color: C.textLight,
          textTransform: "uppercase",
        }}
      >
        Score CORE
      </Text>
      <Text
        style={{
          fontSize: 22,
          fontWeight: 700,
          color: C.gold,
          fontFamily: FONT(),
        }}
      >
        {nota.toFixed(1)}
      </Text>
    </View>
  );
}

// ── Documento ─────────────────────────────────────────────

export function DiagnosticoEstruturalPdf({
  report,
  empresa,
  documento,
}: {
  report: DiagnosticoEstruturalReport;
  empresa: string;
  documento?: DiagnosticoDocumentoVM | null;
}) {
  const doc = documento ?? null;
  const nome = (report?.capa?.empresa ?? empresa).trim();
  const nomeUpper = nome.toUpperCase();

  // Relatório no formato antigo (wrapper v1): uma página honesta em vez de
  // quinze quebradas.
  if (!isDiagnosticoDeckReport(report)) {
    return (
      <Document>
        <Page size={PAGE_16_9} style={{ ...d.page, fontFamily: FONT() }}>
          <View style={{ ...d.content, justifyContent: "center" }}>
            <Text style={{ ...d.title, fontSize: 16 }}>
              Relatório em formato antigo
            </Text>
            <Text style={{ ...d.body, marginTop: 10, maxWidth: 420 }}>
              Este relatório foi gerado antes do novo Relatório de
              Inteligência. Clique em Regerar relatório na tela do Diagnóstico
              Estrutural para produzir o documento no formato atual.
            </Text>
          </View>
          <SlideFooter empresa={nomeUpper} />
        </Page>
      </Document>
    );
  }

  // ── Derivações determinísticas (banco + aritmética local) ─────────
  const indiceStr =
    doc?.indice?.valor != null ? `${doc.indice.valor.toFixed(2)} / 5.0` : null;

  const notaDoPilar = (pilar: string): number | null =>
    doc?.pilarScores.find((p) => p.pilar === pilar)?.nota ?? null;

  const estagioAtual = ESTAGIOS.findIndex(
    (e) => e.nome === doc?.indice?.classificacao,
  );

  // ── Matriz de Validação (artifact `matriz_validacao`, via o VM) ────
  // O MESMO conteúdo da tela de Imersão › Análise do cliente, resumido: as
  // áreas em ordem de gravidade, cortadas no que cabe no slide, com o texto
  // encurtado. Nada é reescrito aqui e a IA do deck não participa — se a tela
  // e o slide divergirem, é porque a Imersão foi reanalisada.
  const validacaoRows = doc?.contradicoes?.validacao ?? [];
  const validacaoResumo = [...validacaoRows]
    .sort(
      (a, b) =>
        (VALIDACAO_ORDEM[a.classificacao] ?? 9) -
        (VALIDACAO_ORDEM[b.classificacao] ?? 9),
    )
    .slice(0, VALIDACAO_MAX_LINHAS);
  const validacaoContagem = (["problema_real", "risco_alto", "saudavel"] as const)
    .map((k) => {
      const n = validacaoRows.filter((r) => r.classificacao === k).length;
      return {
        label: n === 1 ? VALIDACAO_CLASSIF[k].label.toLowerCase() : VALIDACAO_CLASSIF[k].plural,
        cor: VALIDACAO_CLASSIF[k].cor,
        n,
      };
    })
    .filter((c) => c.n > 0);
  const validacaoOcultas = validacaoRows.length - validacaoResumo.length;

  // Um slide por objetivo. Relatórios antigos (objetivo único) são lidos como
  // lista de um item — o documento sai igual, só com um slide de OKR.
  const objetivosOkr = objetivosDoOkr(
    report.okr,
    (doc?.impactos.find((i) => i.papel === "principal")?.pilar ??
      "receita") as never,
  );

  const pilarTerms = Object.values(PILAR_LABEL).concat([
    "Perdas financeiras",
    "Perda",
  ]);

  const fecho = report.fecho ?? { frase: "", destaque: "" };
  const fechoParts =
    fecho.destaque && fecho.frase.includes(fecho.destaque)
      ? fecho.frase.split(fecho.destaque)
      : null;

  return (
    <Document>
      {/* ═══ 1. CAPA ═══ */}
      <Page size={PAGE_16_9} wrap={false} style={{ ...d.page, fontFamily: FONT() }}>
        <View
          style={{
            position: "absolute",
            left: 47,
            top: 0,
            height: 340,
            width: 2.5,
            backgroundColor: C.yellow,
          }}
        />
        <View style={{ paddingLeft: 78, paddingTop: 62, paddingRight: 54 }}>
          <Text
            style={{
              fontSize: 7,
              letterSpacing: 1.8,
              fontWeight: 700,
              textTransform: "uppercase",
              color: "#57544E",
              fontFamily: FONT(),
            }}
          >
            Relatório de Inteligência
          </Text>
          <Text
            style={{
              marginTop: 22,
              fontSize: 37,
              fontWeight: 700,
              textTransform: "uppercase",
              lineHeight: 1.18,
              color: C.ink,
              fontFamily: FONT(),
            }}
          >
            Diagnóstico{"\n"}Estrutural{" "}
            <Text style={{ color: "#B7B2A9" }}>CORE</Text>
          </Text>
          <View style={{ alignItems: "flex-end", marginTop: 34 }}>
            <Text
              style={{
                fontSize: 16.5,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: 0.6,
                color: C.yellow,
                fontFamily: FONT(),
              }}
            >
              {nomeUpper}
            </Text>
            <Text
              style={{
                marginTop: 13,
                fontSize: 10.5,
                color: C.text,
                textAlign: "right",
                lineHeight: 1.45,
                maxWidth: 300,
              }}
            >
              {report.capa.subtitulo}
            </Text>
            <View
              style={{
                marginTop: 20,
                width: 312,
                borderBottomWidth: 1,
                borderBottomColor: "#DCD9D2",
              }}
            />
            <View style={{ flexDirection: "row", marginTop: 13 }}>
              <Text style={{ fontSize: 7.5, color: C.textLight }}>DATA </Text>
              <Text
                style={{ fontSize: 7.5, fontWeight: 700, fontFamily: FONT() }}
              >
                {report.capa.data.replace(/\//g, ".")}
              </Text>
              <Text
                style={{ fontSize: 7.5, color: C.textLight, marginLeft: 34 }}
              >
                CONSULTOR{" "}
              </Text>
              <Text
                style={{
                  fontSize: 7.5,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  fontFamily: FONT(),
                }}
              >
                {report.capa.consultor ?? "BRL Educação"}
              </Text>
            </View>
            <Text
              style={{
                marginTop: 12,
                fontSize: 8,
                fontWeight: 700,
                letterSpacing: 0.6,
                textTransform: "uppercase",
                fontFamily: FONT(),
              }}
            >
              {nomeUpper}
            </Text>
          </View>
        </View>
        <Image
          src={CORE_LOGO}
          style={{ position: "absolute", bottom: 12, left: 28, width: 74 }}
        />
      </Page>

      {/* ═══ 2. SUMÁRIO EXECUTIVO ═══ */}
      <Slide empresa={nomeUpper}>
        <Dash />
        <SlideTitle size={19}>{`Sumário executivo: a jornada da ${nome}`}</SlideTitle>
        {/* Colunas em fluxo com overflow escondido: texto acima do teto é
            cortado NA LINHA, nunca por baixo da faixa de destaques. */}
        <View
          style={{
            flexDirection: "row",
            marginTop: 22,
            flex: 1,
            overflow: "hidden",
            marginBottom: 10,
          }}
        >
          {[
            { label: "Quem somos", bloco: report.sumario.quem_somos },
            { label: "Onde estamos", bloco: report.sumario.onde_estamos },
            {
              label: "Onde queremos chegar",
              bloco: report.sumario.onde_queremos_chegar,
            },
          ].map((col, i) => (
            <View
              key={col.label}
              style={{ flex: 1, marginRight: i < 2 ? 24 : 0 }}
            >
              <Text style={d.colLabel}>{col.label}</Text>
              <Text style={d.colTitle}>{col.bloco.titulo}</Text>
              <NumbersBold text={col.bloco.texto} style={d.body} />
            </View>
          ))}
        </View>
        {/* Faixa de destaques: 3 da IA + SCORE CORE do banco. */}
        <View
          style={{
            flexDirection: "row",
            backgroundColor: C.band,
            borderLeftWidth: 3,
            borderLeftColor: C.ink,
            paddingVertical: 12,
            paddingHorizontal: 16,
          }}
        >
          {report.sumario.destaques.slice(0, 3).map((s) => (
            <View key={s.label} style={{ flex: 1, paddingRight: 10 }}>
              <Text style={{ ...d.colLabel, marginBottom: 4 }}>{s.label}</Text>
              <Text
                style={{ fontSize: 9.5, fontWeight: 700, fontFamily: FONT() }}
              >
                {s.valor}
              </Text>
            </View>
          ))}
          <View style={{ flex: 0.7 }}>
            <Text style={{ ...d.colLabel, marginBottom: 4 }}>Score CORE</Text>
            <Text
              style={{
                fontSize: 9.5,
                fontWeight: 700,
                color: C.gold,
                fontFamily: FONT(),
              }}
            >
              {indiceStr ?? "—"}
            </Text>
          </View>
        </View>
      </Slide>

      {/* ═══ 3. VISÃO ESTRUTURAL: O FLUXO DO SISTEMA ═══ */}
      <Slide empresa={nomeUpper}>
        <Dash />
        <SlideTitle>Visão estrutural: o fluxo do sistema</SlideTitle>
        <View
          style={{
            flexDirection: "row",
            marginTop: 30,
            alignItems: "flex-start",
          }}
        >
          {report.fluxo_sistema.cadeia.map((c, i) => (
            <View
              key={c.pilar}
              style={{ flexDirection: "row", alignItems: "flex-start" }}
            >
              <View style={{ width: 96, alignItems: "center" }}>
                {/* borderWidth: 0 explode no resolver de shorthand do
                    @react-pdf (zero é falsy) — em vez disso, o box amarelo
                    simplesmente não declara borda. */}
                <View
                  style={{
                    width: 96,
                    height: 33,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: i === 0 ? C.yellow : C.card,
                    ...(i === 0
                      ? null
                      : { borderWidth: 1.1, borderColor: C.ink }),
                  }}
                >
                  <Text
                    style={{
                      fontSize: 8.5,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                      fontFamily: FONT(),
                    }}
                  >
                    {PILAR_LABEL[c.pilar] ?? c.pilar}
                  </Text>
                </View>
                <Text
                  style={{
                    marginTop: 8,
                    fontSize: 5.8,
                    letterSpacing: 1.1,
                    textTransform: "uppercase",
                    color: i === 0 ? C.gold : C.textLight,
                  }}
                >
                  {c.tag}
                </Text>
              </View>
              {/* conector tracejado entre os boxes (SVG: borderStyle dashed
                  em View exige os 4 lados definidos e quebra o render) */}
              <View style={{ width: 27, marginTop: 12 }}>
                <Svg width={27} height={8} viewBox="0 0 27 8">
                  <Line
                    x1={2}
                    y1={4}
                    x2={25}
                    y2={4}
                    stroke="#B9B5AD"
                    strokeWidth={1.2}
                    strokeDasharray="3 2.4"
                  />
                </Svg>
              </View>
            </View>
          ))}
          <View style={{ width: 96, alignItems: "center" }}>
            <View
              style={{
                width: 96,
                height: 33,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: C.card,
                borderWidth: 1.4,
                borderColor: C.yellow,
              }}
            >
              <Text
                style={{
                  fontSize: 8.5,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                  color: C.gold,
                  fontFamily: FONT(),
                }}
              >
                Perda
              </Text>
            </View>
            <Text
              style={{
                marginTop: 8,
                fontSize: 5.8,
                letterSpacing: 1.1,
                textTransform: "uppercase",
                color: C.gold,
              }}
            >
              Impacto final
            </Text>
          </View>
        </View>
        <Text
          style={{
            marginTop: 40,
            fontSize: 10,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: 0.4,
            fontFamily: FONT(),
          }}
        >
          Interdependência sistêmica e efeito cascata
        </Text>
        <BoldTerms
          text={report.fluxo_sistema.efeito_cascata}
          terms={pilarTerms}
          ci
          style={{
            ...d.body,
            fontSize: 9,
            lineHeight: 1.75,
            marginTop: 10,
            textAlign: "left",
          }}
        />
      </Slide>

      {/* ═══ 4. MATRIZ DE CONTRADIÇÕES ═══ */}
      <Slide empresa={nomeUpper}>
        <Dash />
        <SlideTitle size={19}>
          Análise de coerência: matriz de contradições
        </SlideTitle>
        <View
          style={{
            flexDirection: "row",
            marginTop: 26,
            borderBottomWidth: 1.4,
            borderBottomColor: C.ink,
            paddingBottom: 6,
          }}
        >
          <Text style={{ ...d.colLabel, width: 64, marginBottom: 0 }}>Pilar</Text>
          <Text style={{ ...d.colLabel, flex: 1, marginBottom: 0 }}>
            Percepção interna
          </Text>
          <Text style={{ ...d.colLabel, flex: 1, marginBottom: 0 }}>
            Realidade operacional
          </Text>
          <Text style={{ ...d.colLabel, flex: 1.12, marginBottom: 0 }}>
            Evidência técnica
          </Text>
          <Text style={{ ...d.colLabel, width: 116, marginBottom: 0 }}>
            Leitura CORE
          </Text>
        </View>
        {report.matriz_contradicoes.map((r) => (
          <View
            key={r.pilar}
            style={{
              flexDirection: "row",
              paddingVertical: 12,
              borderBottomWidth: 0.7,
              borderBottomColor: C.track,
            }}
          >
            <Text
              style={{
                width: 64,
                fontSize: 8,
                fontWeight: 700,
                fontFamily: FONT(),
                paddingRight: 6,
              }}
            >
              {PILAR_LABEL[r.pilar] ?? r.pilar}
            </Text>
            <Text
              style={{ flex: 1, fontSize: 7.5, color: C.text, lineHeight: 1.5, paddingRight: 10 }}
            >
              {r.percepcao_interna}
            </Text>
            <Text
              style={{
                flex: 1,
                fontSize: 7.5,
                fontWeight: 700,
                color: C.ink,
                lineHeight: 1.5,
                paddingRight: 10,
                fontFamily: FONT(),
              }}
            >
              {r.realidade_operacional}
            </Text>
            <Text
              style={{ flex: 1.12, fontSize: 7.5, color: C.text, lineHeight: 1.5, paddingRight: 10 }}
            >
              {r.evidencia_tecnica}
            </Text>
            <Text
              style={{
                width: 116,
                fontSize: 7.5,
                fontWeight: 700,
                color: C.ink,
                lineHeight: 1.5,
                fontFamily: FONT(),
              }}
            >
              {r.leitura_core}
            </Text>
          </View>
        ))}
      </Slide>

      {/* ═══ 5. MATRIZ DE VALIDAÇÃO ═══ */}
      {/* Só entra quando a Imersão foi analisada (`core-analyze-imersao`).
          Ciclo sem a matriz → o deck pula o slide em vez de imprimir uma
          tabela vazia. */}
      {validacaoResumo.length > 0 ? (
        <Slide empresa={nomeUpper}>
          <Dash />
          <SlideTitle size={19}>
            Triangulação das fontes: matriz de validação
          </SlideTitle>
          <Text
            style={{ fontSize: 7.5, color: C.text, marginTop: 8, maxWidth: 430 }}
          >
            O que o dono relata, o que a liderança relata e o que os dados
            mostram — confrontados área a área até a realidade consolidada.
          </Text>
          <View
            style={{
              flexDirection: "row",
              marginTop: 16,
              borderBottomWidth: 1.4,
              borderBottomColor: C.ink,
              paddingBottom: 6,
            }}
          >
            <Text style={{ ...d.colLabel, width: 58, marginBottom: 0 }}>Área</Text>
            <Text style={{ ...d.colLabel, flex: 1, marginBottom: 0 }}>
              Dono relata
            </Text>
            <Text style={{ ...d.colLabel, flex: 1, marginBottom: 0 }}>
              Líder relata
            </Text>
            <Text style={{ ...d.colLabel, flex: 1, marginBottom: 0 }}>Dados</Text>
            <Text style={{ ...d.colLabel, flex: 1.15, marginBottom: 0 }}>
              Realidade consolidada
            </Text>
            <Text style={{ ...d.colLabel, width: 74, marginBottom: 0 }}>
              Classificação
            </Text>
          </View>
          {validacaoResumo.map((r, i) => {
            const classif =
              VALIDACAO_CLASSIF[r.classificacao] ??
              VALIDACAO_CLASSIF.problema_real;
            return (
              <View
                key={`${r.area}-${i}`}
                style={{
                  flexDirection: "row",
                  paddingVertical: 7,
                  borderBottomWidth: 0.7,
                  borderBottomColor: C.track,
                }}
              >
                <Text
                  style={{
                    width: 58,
                    fontSize: 8,
                    fontWeight: 700,
                    fontFamily: FONT(),
                    paddingRight: 6,
                  }}
                >
                  {resumir(r.area, 22)}
                </Text>
                <Text
                  style={{
                    flex: 1,
                    fontSize: 7.5,
                    color: C.text,
                    lineHeight: 1.5,
                    paddingRight: 10,
                  }}
                >
                  {`“${resumir(r.dono, 72)}”`}
                </Text>
                <Text
                  style={{
                    flex: 1,
                    fontSize: 7.5,
                    color: C.text,
                    lineHeight: 1.5,
                    paddingRight: 10,
                  }}
                >
                  {`“${resumir(r.lider, 72)}”`}
                </Text>
                <Text
                  style={{
                    flex: 1,
                    fontSize: 7.5,
                    color: C.text,
                    lineHeight: 1.5,
                    paddingRight: 10,
                  }}
                >
                  {resumir(r.dados, 72)}
                </Text>
                <Text
                  style={{
                    flex: 1.15,
                    fontSize: 7.5,
                    fontWeight: 700,
                    color: C.ink,
                    lineHeight: 1.5,
                    paddingRight: 10,
                    fontFamily: FONT(),
                  }}
                >
                  {resumir(r.realidade, 88)}
                </Text>
                <View style={{ width: 74 }}>
                  <View
                    style={{
                      borderWidth: 0.8,
                      borderColor: classif.cor,
                      borderRadius: 7,
                      paddingVertical: 2.5,
                      paddingHorizontal: 5,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 6.2,
                        fontWeight: 700,
                        letterSpacing: 0.5,
                        textTransform: "uppercase",
                        color: classif.cor,
                        textAlign: "center",
                        fontFamily: FONT(),
                      }}
                    >
                      {classif.label}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
          <View style={{ flexDirection: "row", marginTop: 10 }}>
            <Text style={{ fontSize: 6.6, color: C.textLight }}>
              {`${validacaoRows.length} ${validacaoRows.length === 1 ? "área triangulada" : "áreas trianguladas"}: `}
            </Text>
            {validacaoContagem.map((c, i) => (
              <Text
                key={c.label}
                style={{
                  fontSize: 6.6,
                  fontWeight: 700,
                  color: c.cor,
                  fontFamily: FONT(),
                  marginLeft: i > 0 ? 6 : 0,
                }}
              >
                {`${c.n} ${c.label}`}
              </Text>
            ))}
            {validacaoOcultas > 0 ? (
              <Text style={{ fontSize: 6.6, color: C.textLight, marginLeft: 8 }}>
                {`— ${validacaoOcultas} ${validacaoOcultas === 1 ? "área ficou fora do slide" : "áreas ficaram fora do slide"}, na análise completa da Imersão`}
              </Text>
            ) : null}
          </View>
        </Slide>
      ) : null}

      {/* ═══ 6-9. FORÇA DE ATUAÇÃO (um por pilar) ═══ */}
      {report.forca_por_pilar.map((f) => (
        <Slide key={f.pilar} empresa={nomeUpper} variant="card">
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
            }}
          >
            <View>
              <Eyebrow>Análise de pilar</Eyebrow>
              <SlideTitle>{`Força de atuação: ${PILAR_LABEL[f.pilar] ?? f.pilar}`}</SlideTitle>
            </View>
            <ScoreBadge nota={notaDoPilar(f.pilar)} />
          </View>
          <View style={{ flexDirection: "row", marginTop: 24 }}>
            {[
              { label: "Contradição", bloco: f.contradicao },
              { label: "Sintomas", bloco: f.sintomas },
              { label: "Causa raiz", bloco: f.causa_raiz },
            ].map((col, i) => (
              <View
                key={col.label}
                style={{ flex: 1, marginRight: i < 2 ? 24 : 0 }}
              >
                <Text style={d.colLabel}>{col.label}</Text>
                <Text style={d.colTitle}>{col.bloco.titulo}</Text>
                <NumbersBold text={col.bloco.texto} style={d.body} />
              </View>
            ))}
          </View>
        </Slide>
      ))}

      {/* ═══ 10. ÁRVORE DE CAUSA RAIZ ═══ */}
      <Slide empresa={nomeUpper} variant="card">
        <Eyebrow>Arquitetura do problema</Eyebrow>
        <SlideTitle size={19}>Árvore de causa raiz: análise textual</SlideTitle>
        {[
          {
            label: "Sintomas visíveis",
            titulo: "Manifestações Superficiais",
            texto: report.arvore_causa_raiz.sintomas_visiveis,
          },
          {
            label: "Por quê? (nível 1)",
            titulo: "Causas Imediatas",
            texto: report.arvore_causa_raiz.causas_imediatas,
          },
          {
            label: "Por quê? (nível 2)",
            titulo: "Causas Subjacentes",
            texto: report.arvore_causa_raiz.causas_subjacentes,
          },
        ].map((row, i) => (
          <View
            key={row.label}
            style={{ flexDirection: "row", marginTop: i === 0 ? 18 : 13 }}
          >
            <Text style={{ ...d.colLabel, width: 118, marginBottom: 0 }}>
              {row.label}
            </Text>
            <View style={{ flex: 1 }}>
              <Text
                style={{ fontSize: 9.5, fontWeight: 700, fontFamily: FONT() }}
              >
                {row.titulo}
              </Text>
              <Text
                style={{ ...d.body, fontSize: 7.8, marginTop: 4, textAlign: "left" }}
              >
                {row.texto}
              </Text>
            </View>
          </View>
        ))}
        <View
          style={{
            marginTop: 18,
            backgroundColor: C.yellow,
            paddingVertical: 15,
            alignItems: "center",
          }}
        >
          <Text
            style={{
              fontSize: 6.5,
              letterSpacing: 1.6,
              textTransform: "uppercase",
              color: "#6B5A00",
            }}
          >
            Causa raiz fundamental
          </Text>
          <Text
            style={{
              fontSize: 19,
              fontWeight: 700,
              textTransform: "uppercase",
              color: C.ink,
              marginTop: 4,
              fontFamily: FONT(),
            }}
          >
            {report.arvore_causa_raiz.causa_raiz_fundamental}
          </Text>
        </View>
      </Slide>

      {/* ═══ 11. O SISTEMA EM MOVIMENTO ═══ */}
      <Slide empresa={nomeUpper} variant="white">
        <View style={{ alignItems: "center" }}>
          <Text style={{ ...d.eyebrow, letterSpacing: 3 }}>
            Objetivos do ciclo
          </Text>
          <SlideTitle>O sistema em movimento</SlideTitle>
        </View>
        <View style={{ flexDirection: "row", marginTop: 10 }}>
          {/* Dimensões (metodologia — copy fixa) */}
          <View style={{ width: 152 }}>
            <Text style={{ ...d.colLabel, letterSpacing: 2 }}>Dimensões</Text>
            {[
              {
                dim: "DIM 1",
                titulo: "Sistemas",
                texto: "Cada face é um sistema central do negócio.",
                nota: "Receita · Operação · Gestão · Pessoas · Financeiro, validador transversal",
                dark: false,
              },
              {
                dim: "DIM 2",
                titulo: "Profundidade",
                texto:
                  "Sintoma: o que aparece. Estrutura: como está. Causa raiz: o que sustenta.",
                nota: "atua na causa, não no efeito · 3 níveis por sistema",
                dark: false,
              },
              {
                dim: "DIM 3",
                titulo: "Interdependência",
                texto: "Qualquer ajuste numa face impacta todas as demais.",
                nota: "decisões isoladas = desalinhamento",
                dark: true,
              },
            ].map((c) => (
              <View
                key={c.dim}
                style={{
                  ...(c.dark
                    ? null
                    : { borderWidth: 1, borderColor: C.cardBorder }),
                  backgroundColor: c.dark ? C.black : C.card,
                  padding: 8,
                  marginBottom: 7,
                }}
              >
                <Text
                  style={{
                    fontSize: 5.6,
                    letterSpacing: 1.2,
                    fontWeight: 700,
                    color: C.gold,
                    fontFamily: FONT(),
                  }}
                >
                  {c.dim}
                </Text>
                <Text
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    marginTop: 2,
                    color: c.dark ? C.white : C.ink,
                    fontFamily: FONT(),
                  }}
                >
                  {c.titulo}
                </Text>
                <Text
                  style={{
                    fontSize: 6.3,
                    lineHeight: 1.5,
                    marginTop: 3,
                    color: c.dark ? "#D8D5CF" : C.text,
                  }}
                >
                  {c.texto}
                </Text>
                <Text
                  style={{
                    fontSize: 5.4,
                    lineHeight: 1.4,
                    marginTop: 3,
                    color: c.dark ? C.yellow : C.textLight,
                  }}
                >
                  {c.nota}
                </Text>
              </View>
            ))}
          </View>
          {/* Cubo CORE central */}
          <View style={{ flex: 1, alignItems: "center" }}>
            {/* Mesma geometria do `IsoCubes` que estava aqui: ele desenhava
                um cubo de 100×116pt centrado numa caixa de 186 — a caixa é
                que segura o espaço da coluna. A arte entra no mesmo tamanho,
                na mesma caixa, e na proporção dela própria (354×406 →
                116 × 354/406 = 101.1 de largura), sem esticar. */}
            <View style={{ height: 186, justifyContent: "center" }}>
              <Image src={CORE_CUBO} style={{ width: 101.1, height: 116 }} />
            </View>
            <Text
              style={{
                fontSize: 7,
                fontWeight: 700,
                letterSpacing: 2,
                textTransform: "uppercase",
                marginTop: 2,
                fontFamily: FONT(),
              }}
            >
              Pessoas
            </Text>
            <Text style={{ fontSize: 6, color: C.textLight, marginTop: 1 }}>
              quem faz acontecer
            </Text>
          </View>
          {/* Impacto (prioridades da IA) */}
          <View style={{ width: 188 }}>
            <Text
              style={{ ...d.colLabel, letterSpacing: 2, textAlign: "right" }}
            >
              Impacto
            </Text>
            {/* legenda numerada, como no modelo */}
            {["Prioridade ciclo 1", "Suporte estratégico"]
              .slice(0, report.sistema_em_movimento.prioridades.length)
              .map((t, i) => (
                <View
                  key={t}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    marginBottom: 4,
                  }}
                >
                  <View
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: 6,
                      backgroundColor: i === 0 ? C.ink : "#8B877F",
                      alignItems: "center",
                      justifyContent: "center",
                      marginRight: 5,
                    }}
                  >
                    <Text style={{ fontSize: 6, color: C.white }}>
                      {String(i + 1)}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 6.8, color: C.text }}>{t}</Text>
                </View>
              ))}
            {report.sistema_em_movimento.prioridades.map((p, i) => (
              <View
                key={p.titulo}
                style={{
                  borderWidth: 1,
                  borderColor: C.cardBorder,
                  backgroundColor: C.card,
                  padding: 7,
                  marginBottom: 6,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <View
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: 6,
                      backgroundColor: i === 0 ? C.ink : "#8B877F",
                      alignItems: "center",
                      justifyContent: "center",
                      marginRight: 5,
                    }}
                  >
                    <Text style={{ fontSize: 6, color: C.white }}>
                      {String(i + 1)}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: 8.6,
                      fontWeight: 700,
                      fontFamily: FONT(),
                    }}
                  >
                    {p.titulo}
                  </Text>
                </View>
                <Text style={{ fontSize: 7, marginTop: 3, color: C.ink }}>
                  {p.metrica}
                </Text>
                <Text
                  style={{
                    fontSize: 6,
                    marginTop: 2,
                    color: C.textLight,
                    lineHeight: 1.4,
                  }}
                >
                  {p.nota}
                </Text>
              </View>
            ))}
            <View style={{ backgroundColor: C.yellow, padding: 7 }}>
              <Text
                style={{ fontSize: 8.6, fontWeight: 700, fontFamily: FONT() }}
              >
                Sistema alinhado
              </Text>
              {report.sistema_em_movimento.resultado.map((linha) => (
                <Text
                  key={linha}
                  style={{
                    fontSize: 6.4,
                    marginTop: 1.5,
                    color: "#3A3305",
                    lineHeight: 1.35,
                  }}
                >
                  {linha}
                </Text>
              ))}
            </View>
          </View>
        </View>
        {/* Régua de estágios — classificação do Índice CORE (banco). */}
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 34,
            flexDirection: "row",
          }}
        >
          {ESTAGIOS.map((e, i) => {
            const atual = i === estagioAtual;
            const meta = i === ESTAGIOS.length - 1;
            return (
              <View
                key={e.nome}
                style={{
                  flex: 1,
                  paddingVertical: 6,
                  alignItems: "center",
                  backgroundColor: meta ? C.yellow : C.card,
                  borderWidth: atual ? 1.5 : 1,
                  borderColor: atual ? C.gold : C.cardBorder,
                }}
              >
                <Text
                  style={{
                    fontSize: 7.5,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: 0.6,
                    color: atual && !meta ? C.gold : C.ink,
                    fontFamily: FONT(),
                  }}
                >
                  {e.nome}
                </Text>
                <Text
                  style={{
                    fontSize: 5.6,
                    marginTop: 1.5,
                    color: meta ? "#3A3305" : C.textLight,
                  }}
                >
                  {e.desc}
                </Text>
              </View>
            );
          })}
        </View>
      </Slide>

      {/* ═══ 12. OKR — UM SLIDE POR OBJETIVO ═══ */}
      {objetivosOkr.map((o, idx) => (
        <Slide key={`okr${idx}`} empresa={nomeUpper} variant="white">
          <View
            style={{
              borderLeftWidth: 4,
              borderLeftColor: C.yellow,
              paddingLeft: 12,
            }}
          >
            <Text style={{ ...d.eyebrow, marginBottom: 3 }}>
              {objetivosOkr.length > 1
                ? `Objetivo ${idx + 1} de ${objetivosOkr.length} · ${PILAR_LABEL[o.pilar] ?? o.pilar}`
                : "Objetivo"}
            </Text>
            <Text
              style={{
                fontSize: 15,
                fontWeight: 700,
                lineHeight: 1.3,
                fontFamily: FONT(),
              }}
            >
              {o.objetivo}
            </Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              marginTop: 16,
              borderBottomWidth: 1,
              borderBottomColor: C.ink,
              paddingBottom: 5,
            }}
          >
            <Text style={{ ...d.colLabel, flex: 1, marginBottom: 0 }}>
              Key results (resultado chave)
            </Text>
            <Text style={{ ...d.colLabel, width: 236, marginBottom: 0 }}>
              Meta
            </Text>
          </View>
          {(o.krs ?? []).map((kr, i) => (
            <View
              key={i}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingVertical: 7,
                paddingHorizontal: 6,
                backgroundColor: i % 2 === 0 ? "#FAF8F4" : C.card,
              }}
            >
              <View
                style={{
                  width: 27,
                  height: 16,
                  backgroundColor: C.yellow,
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 10,
                }}
              >
                <Text
                  style={{ fontSize: 6.5, fontWeight: 700, fontFamily: FONT() }}
                >
                  {`KR${i + 1}`}
                </Text>
              </View>
              <Text
                style={{ flex: 1, fontSize: 7.6, color: C.ink, paddingRight: 12 }}
              >
                {kr.descricao}
              </Text>
              <Text
                style={{
                  width: 236,
                  fontSize: 7.6,
                  fontWeight: 700,
                  fontFamily: FONT(),
                }}
              >
                {kr.meta}
              </Text>
            </View>
          ))}
          <Text style={{ ...d.colLabel, letterSpacing: 2, marginTop: 14 }}>
            KPIs de acompanhamento
          </Text>
          <View style={{ flexDirection: "row" }}>
            {(o.kpis ?? []).map((k, i) => (
              <View
                key={`${k.nome}-${i}`}
                style={{
                  flex: 1,
                  marginRight: i < (o.kpis?.length ?? 0) - 1 ? 8 : 0,
                  backgroundColor: C.band,
                  borderWidth: 1,
                  borderColor: C.cardBorder,
                  padding: 8,
                }}
              >
                <Text style={{ fontSize: 6.2, color: C.text, lineHeight: 1.4 }}>
                  {k.nome}
                </Text>
                <Text
                  style={{
                    fontSize: 13.5,
                    fontWeight: 700,
                    color: C.gold,
                    marginTop: 3,
                    fontFamily: FONT(),
                  }}
                >
                  {k.valor_atual}
                </Text>
                <Text style={{ fontSize: 5.8, color: C.textLight, marginTop: 2 }}>
                  {`meta: ${k.meta}`}
                </Text>
              </View>
            ))}
          </View>
        </Slide>
      ))}

      {/* ═══ 13. CRONOGRAMA ═══ */}
      <Slide empresa={nomeUpper} variant="white">
        <View
          style={{
            borderLeftWidth: 4,
            borderLeftColor: C.yellow,
            paddingLeft: 12,
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: 700, fontFamily: FONT() }}>
            Cronograma de Implementação
          </Text>
          <Text style={{ fontSize: 6.5, color: C.textLight, marginTop: 3 }}>
            {`16 semanas · ${report.cronograma.length} fases · ${nome}`}
          </Text>
        </View>
        <View style={{ marginTop: 10 }}>
          <GanttChart
            fases={report.cronograma.map((f) => ({
              nome: f.nome,
              inicio: f.semana_inicio,
              fim: f.semana_fim,
            }))}
            width={628}
            height={128}
          />
        </View>
        <View
          style={{
            flexDirection: "row",
            marginTop: 6,
            borderBottomWidth: 1,
            borderBottomColor: C.ink,
            paddingBottom: 4,
          }}
        >
          <Text style={{ ...d.colLabel, flex: 0.9, marginBottom: 0 }}>Fase</Text>
          <Text style={{ ...d.colLabel, width: 66, marginBottom: 0 }}>
            Período
          </Text>
          <Text style={{ ...d.colLabel, flex: 1.7, marginBottom: 0 }}>
            Foco principal
          </Text>
        </View>
        {report.cronograma.map((f, i) => (
          <View
            key={f.nome}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingVertical: 5.5,
              paddingHorizontal: 4,
              backgroundColor: i % 2 === 0 ? "#FAF8F4" : C.card,
            }}
          >
            <View style={{ flex: 0.9, flexDirection: "row", alignItems: "center" }}>
              <View
                style={{
                  width: 5,
                  height: 5,
                  backgroundColor: C.yellow,
                  marginRight: 6,
                }}
              />
              <Text
                style={{ fontSize: 7.4, fontWeight: 700, fontFamily: FONT() }}
              >
                {`${i + 1}. ${f.nome}`}
              </Text>
            </View>
            <Text style={{ width: 66, fontSize: 7, color: C.textLight }}>
              {`S${f.semana_inicio}–S${f.semana_fim}`}
            </Text>
            <Text
              style={{ flex: 1.7, fontSize: 7, color: C.text, lineHeight: 1.4 }}
            >
              {f.foco}
            </Text>
          </View>
        ))}
      </Slide>

      {/* ═══ 14. FECHO ═══ */}
      <Slide empresa={nomeUpper} variant="card">
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <Text
            style={{
              fontSize: 19,
              fontWeight: 700,
              textTransform: "uppercase",
              textAlign: "center",
              lineHeight: 1.5,
              maxWidth: 540,
              fontFamily: FONT(),
            }}
          >
            {fechoParts ? (
              <>
                {fechoParts[0]}
                <Text style={{ color: C.yellow }}>{fecho.destaque}</Text>
                {fechoParts.slice(1).join(fecho.destaque)}
              </>
            ) : (
              fecho.frase
            )}
          </Text>
          <View style={{ ...d.dash, marginTop: 26, marginBottom: 0 }} />
          <View style={{ flexDirection: "row", marginTop: 34 }}>
            {[
              { label: "Consultoria", valor: "BRL Educação" },
              ...(report.capa.consultor
                ? [{ label: "Consultor", valor: report.capa.consultor }]
                : []),
              { label: "Website", valor: "brllabs.com.br" },
            ].map((c) => (
              <View
                key={c.label}
                style={{ alignItems: "center", marginHorizontal: 22 }}
              >
                <Text style={{ ...d.colLabel, marginBottom: 3 }}>{c.label}</Text>
                <Text style={{ fontSize: 8.5, color: C.ink }}>{c.valor}</Text>
              </View>
            ))}
          </View>
        </View>
      </Slide>
    </Document>
  );
}
