/**
 * Base do deck 16:9 do CORE — tema claro do Relatório de Inteligência.
 *
 * Modelo visual: docs/core/tech_distribuidora_slides_okr_cronograma. Fundo
 * creme, título preto pesado em caixa alta, amarelo Pineapple como único
 * acento, logo CORE no pé esquerdo e a empresa no pé direito.
 *
 * Página 720×405pt (16:9) — mesma proporção do modelo, então toda medida
 * tirada dele em px (preview de 1000px de largura) vira pt multiplicando
 * por 0.72.
 */
import { Font, Image, StyleSheet, Text, View } from "@react-pdf/renderer";

export const PAGE_16_9: [number, number] = [720, 405];

// ── Paleta (modelo + brandkit CORE) ───────────────────────
export const C = {
  bg: "#FAF8F4",
  card: "#FFFFFF",
  cardBorder: "#ECE9E2",
  band: "#F1EFE9",
  ink: "#141414",
  text: "#55524C",
  textLight: "#8B877F",
  yellow: "#FFCD01",
  /** Números-score e acentos sobre fundo claro — amarelo puro lava. */
  gold: "#E9A800",
  black: "#141414",
  grayBar: "#7E7B76",
  ganttGray: "#C9C6BF",
  track: "#EDEAE3",
  white: "#FFFFFF",
} as const;

// ── Ambiente ──────────────────────────────────────────────
// Detecção por process.versions.node, NÃO por `typeof window`: o vitest roda
// em jsdom (window existe) mas os assets continuam sendo os do disco.
const IS_NODE =
  typeof process !== "undefined" &&
  !!(process as { versions?: { node?: string } }).versions?.node;

const cwd = () =>
  IS_NODE ? (process as unknown as { cwd(): string }).cwd() : "";

/**
 * Logos. No browser o vite resolve `new URL(...)` para o asset com hash; em
 * Node esse caminho não existe e o @react-pdf falha com "fetch failed" — o
 * ramo de Node lê direto do disco do repo.
 */
export const asset = (file: string, viteUrl: URL) =>
  IS_NODE ? `${cwd()}/src/assets/${file}` : viteUrl.href;

export const CORE_LOGO = asset(
  "core-product-logo.png",
  new URL("../../../assets/core-product-logo.png", import.meta.url),
);

/**
 * Cubo CORE do slide "O sistema em movimento" — arte de marca, PNG com fundo
 * transparente (o slide é branco). Substituiu o `IsoCubes` desenhado em SVG.
 */
export const CORE_CUBO = asset(
  "core-cubo-sistema.png",
  new URL("../../../assets/core-cubo-sistema.png", import.meta.url),
);

/**
 * Sora — SÓ NO BROWSER, deliberadamente.
 *
 * Em Node o @react-pdf produz um subset quebrado destes TTFs (tabela DSIG):
 * o PDF declara a fonte embutida mas o programa é inválido e a página sai SEM
 * TEXTO NENHUM. Testado com registro no topo do módulo e preguiçoso — quebra
 * dos dois jeitos. No browser o caminho é outro (fetch → ArrayBuffer) e
 * funciona; é o mesmo /fonts/*.ttf que a devolutiva usa em produção.
 *
 * Consequência: PDF gerado em Node (testes, preview de CLI) sai em Helvetica.
 * Layout, cor e gráfico idênticos; só a tipografia difere.
 */
const SORA_WEIGHTS = [
  { file: "Sora-Regular.ttf", fontWeight: 400 as const },
  { file: "Sora-SemiBold.ttf", fontWeight: 600 as const },
  { file: "Sora-Bold.ttf", fontWeight: 700 as const },
];

let fontsReady = false;
export function registerDeckFonts(): boolean {
  if (IS_NODE) return false;
  if (!fontsReady) {
    Font.register({
      family: "Sora",
      fonts: SORA_WEIGHTS.map((w) => ({
        src: `/fonts/${w.file}`,
        fontWeight: w.fontWeight,
      })),
    });
    fontsReady = true;
  }
  return true;
}

/** Família a usar em todo estilo com texto. `undefined` = Helvetica (Node). */
export const FONT = (): string | undefined =>
  registerDeckFonts() ? "Sora" : undefined;

// Palavra nunca é hifenizada: o algoritmo default quebra português em
// pontos errados ("estru-tural"), e num deck denso isso salta aos olhos.
Font.registerHyphenationCallback((word) => [word]);

// ── Estilos compartilhados ────────────────────────────────
export const d = StyleSheet.create({
  page: {
    backgroundColor: C.bg,
    color: C.ink,
    fontSize: 8,
    // Sem isto o @react-pdf encolhe a página à altura do conteúdo quando o
    // size vem como array — o deck sai com slides de alturas diferentes.
    minHeight: PAGE_16_9[1],
  },
  /** Conteúdo padrão: margem do modelo (~46pt) e espaço pro rodapé. */
  content: {
    paddingHorizontal: 46,
    paddingTop: 28,
    paddingBottom: 40,
    flexGrow: 1,
  },
  /** Painel branco dos slides "card" (análise de pilar, árvore, foco...). */
  cardPanel: {
    position: "absolute",
    top: 14,
    left: 14,
    right: 14,
    bottom: 14,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 6,
  },
  /** Traço amarelo acima do título (slides sem eyebrow) — 56pt no modelo. */
  dash: {
    width: 56,
    height: 3.5,
    backgroundColor: C.yellow,
    marginBottom: 12,
  },
  eyebrow: {
    fontSize: 6.5,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: C.textLight,
    marginBottom: 6,
  },
  title: {
    fontSize: 21,
    fontWeight: 700,
    textTransform: "uppercase",
    color: C.ink,
    letterSpacing: 0.2,
    lineHeight: 1.15,
  },
  colLabel: {
    fontSize: 6.2,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: C.textLight,
    marginBottom: 7,
  },
  colTitle: {
    fontSize: 11,
    fontWeight: 700,
    color: C.ink,
    marginBottom: 8,
    lineHeight: 1.25,
    // Reserva de 2 linhas: os corpos das 3 colunas começam alinhados mesmo
    // quando só um título quebra — é assim no modelo.
    minHeight: 28,
  },
  body: {
    fontSize: 8,
    color: C.text,
    lineHeight: 1.65,
    textAlign: "justify",
  },
});

// ── Blocos compartilhados ─────────────────────────────────

/** Rodapé de todo slide: logo CORE à esquerda, empresa à direita. */
export function SlideFooter({ empresa }: { empresa?: string }) {
  return (
    <>
      <Image
        src={CORE_LOGO}
        style={{ position: "absolute", bottom: 12, left: 28, width: 64 }}
      />
      {empresa ? (
        <Text
          style={{
            position: "absolute",
            bottom: 16,
            right: 30,
            fontSize: 7,
            fontWeight: 700,
            letterSpacing: 0.8,
            textTransform: "uppercase",
            color: "#57544E",
            fontFamily: FONT(),
          }}
        >
          {empresa}
        </Text>
      ) : null}
    </>
  );
}

/**
 * Texto com trechos em negrito: divide `text` nas ocorrências de `terms` e
 * devolve spans. É como o modelo destaca os nomes de pilar dentro da prosa.
 */
export function BoldTerms({
  text,
  terms,
  style,
  ci = false,
}: {
  text: string;
  terms: string[];
  style?: Record<string, unknown>;
  /** Case-insensitive: a prosa da IA ora capitaliza o pilar, ora não. */
  ci?: boolean;
}) {
  const escaped = terms
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (escaped.length === 0) return <Text style={style}>{text}</Text>;
  const re = new RegExp(`(${escaped.join("|")})`, ci ? "gi" : "g");
  // split com UM grupo de captura: os matches ficam nos índices ímpares.
  // (re.test(parte) seria stateful por causa do flag g e classificaria errado.)
  const parts = text.split(re);
  return (
    <Text style={style}>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Text
            key={i}
            style={{ fontWeight: 700, color: C.ink, fontFamily: FONT() }}
          >
            {p}
          </Text>
        ) : (
          <Text key={i}>{p}</Text>
        ),
      )}
    </Text>
  );
}

/**
 * Prosa com os NÚMEROS em negrito — "R$ 48.000/mês", "8%", "150h", "2 de 3".
 * É o tratamento tipográfico do modelo para valores dentro do texto corrido.
 */
const NUM_RE =
  /(R\$\s?[\d.,]+(?:\s?(?:milhões|milhão|mil|k)\b)?(?:\/mês)?|\d+(?:[.,]\d+)?%|\b\d+h\+?\b|\b\d+\s?de\s?\d+\b)/g;

export function NumbersBold({
  text,
  style,
}: {
  text: string;
  style?: Record<string, unknown>;
}) {
  const parts = text.split(NUM_RE);
  return (
    <Text style={style}>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Text
            key={i}
            style={{ fontWeight: 700, color: C.ink, fontFamily: FONT() }}
          >
            {p}
          </Text>
        ) : (
          <Text key={i}>{p}</Text>
        ),
      )}
    </Text>
  );
}

// ── Formatação ────────────────────────────────────────────

/** "R$ 128.000" — inteiro, sem centavos (cards de perda do modelo). */
export const fmtBRL = (v: number) =>
  `R$ ${Math.round(v).toLocaleString("pt-BR")}`;

/** "R$ 196.000,00" — o total do vazamento, com centavos como no modelo. */
export const fmtBRLCents = (v: number) =>
  `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "R$ 450k" — eixo do waterfall. */
export const fmtK = (v: number) =>
  v === 0 ? "R$ 0" : `R$ ${Math.round(v / 1000)}k`;
