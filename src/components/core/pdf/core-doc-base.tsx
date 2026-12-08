/**
 * Identidade visual CORE para os DOCUMENTOS A4 (não o deck 16:9).
 *
 * Modelos: `ID VISUAL CORE.pdf` — plano de 16 semanas, OKR,
 * mapa de decisão e relatório de evolução, todos da mesma família.
 * Fundo preto com mosaico de triângulos quase imperceptível, filete
 * amarelo Pineapple no topo de toda página, lockup CORE + BrlEducação no canto
 * superior esquerdo, "CORE — BRL LABS" em caixa alta espaçada à direita e
 * rodapé com filete e número da página em amarelo.
 *
 * Toda medida aqui saiu do PDF modelo em PONTOS (ver `A4_DOC`), lida com
 * pdfjs: posição de texto, caixa dos painéis, período do padrão de fundo.
 *
 * Convive com `pdf-base.ts` (identidade antiga, clara/vermelha) — os demais
 * documentos continuam nela até serem migrados um a um.
 */
import {
  Image,
  Path,
  Polygon,
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { asset, FONT } from "./core-deck-base";

/**
 * Tamanho de página do modelo. NÃO é o A4 exato de `pdf-base` (595.28×841.89):
 * o PDF modelo nasceu de HTML impresso pelo Chrome, que arredonda para
 * 595.92×842.88. Manter o número do modelo faz as medidas abaixo baterem.
 */
export const A4_DOC: [number, number] = [595.92, 842.88];
const [PAGE_W, PAGE_H] = A4_DOC;

/** Margem lateral do modelo, igual na capa e no miolo. */
export const DOC_MARGIN = 51;

// ── Paleta (amostrada pixel a pixel do PDF modelo) ────────────────────
export const DOC = {
  /** Fundo da página, por baixo do mosaico (e texto sobre a pastilha amarela). */
  bg: "#111111",
  /** Painel de callout e de cartão de risco. */
  panel: "#1B1B1B",
  /** Único acento da identidade — amarelo Pineapple. */
  yellow: "#FFCD01",
  /** Títulos e textos de maior peso. */
  white: "#FFFFFF",
  /** Corpo de texto. */
  text: "#E6E6E6",
  /** Texto da ação da semana — um fio mais claro que o corpo narrativo. */
  action: "#EDEDED",
  /** Corpo de texto dentro de painel. */
  textPanel: "#D0D0D0",
  /** Rótulo em negrito de linha de metadado ("Dono:", "Entregável:"). */
  label: "#D8D8D8",
  /** Valor do metadado. */
  meta: "#ADADAD",
  /** Complemento esmaecido ao lado do título ("(semanas 1-4)"). */
  muted: "#BDBDBD",
  /** Rodapé. */
  footer: "#9A9A9A",
  /** Filete do rodapé e fio entre as linhas da tabela. */
  rule: "#2A2A2A",
  /** Assinatura "Clareza · Organização · ..." no pé da capa. */
  tagline: "#8A8A8A",
  /** Subtítulo da capa. */
  coverSubtitle: "#DADADA",
  /** Valor dos metadados da capa (consultor, data). */
  coverMeta: "#CFCFCF",

  // Cartões, mini-cartões e tabela — amostrados nos modelos de OKR, Mapa de
  // Decisão e Relatório de Evolução (mesma família do plano de 16 semanas).
  /** Fio de 1pt que contorna o cartão de conteúdo. */
  cardBorder: "#2C2C2C",
  /** Mini-cartão dentro de um cartão (Baseline / Alvo / Prazo). */
  panelAlt: "#151515",
  /** Dado dentro de mini-cartão e de célula destacada da tabela. */
  panelData: "#DADADA",
  /** Corpo esmaecido do callout ("Por que importa: ..."). */
  panelMeta: "#B5B5B5",
  /** Rótulo cinza do cartão de destaque ("PILAR PRINCIPAL"). */
  cardLabel: "#A5A5A5",
  /** Fundo da linha zebrada da tabela (as de índice par). */
  zebra: "#161616",
} as const;

// ── Marca ─────────────────────────────────────────────────────────────

/**
 * CORE branco (cubo amarelo + wordmark + assinatura). Byte a byte o mesmo
 * arquivo que `CORE - principal_2.png`, mas por este nome — sem espaço no
 * caminho, que é o que o `new URL(...)` do vite resolve sem susto.
 */
const CORE_MARCA = asset(
  "core-product-logo-sidebar.png",
  new URL("../../../assets/core-product-logo-sidebar.png", import.meta.url),
);

const BRL_EDUCACAO = asset(
  "brl-educacao.png",
  new URL("../../../assets/brl-educacao.png", import.meta.url),
);

/**
 * Proporções do lockup, medidas na imagem que o PDF modelo embute (4000×1519):
 * o CORE ocupa a faixa de cima inteira e o "BrlEducação" vem centralizado
 * abaixo. Tudo relativo à LARGURA, para o lockup escalar inteiro.
 */
const LOCKUP = {
  ratioH: 1519 / 4000,
  coreH: 1189 / 4000,
  brlX: 2007 / 4000,
  brlY: 1298 / 4000,
  brlW: 1194 / 4000,
  brlH: 221 / 4000,
};

/** Lockup CORE + BrlEducação. `width` manda; a altura sai da proporção. */
export function CoreLockup({ width }: { width: number }) {
  return (
    <View style={{ width, height: width * LOCKUP.ratioH }}>
      <Image
        src={CORE_MARCA}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width,
          height: width * LOCKUP.coreH,
        }}
      />
      <Image
        src={BRL_EDUCACAO}
        style={{
          position: "absolute",
          left: width * LOCKUP.brlX,
          top: width * LOCKUP.brlY,
          width: width * LOCKUP.brlW,
          height: width * LOCKUP.brlH,
        }}
      />
    </View>
  );
}

// ── Mosaico de fundo ──────────────────────────────────────────────────
/**
 * O modelo cobre a página com faixas de triângulos de base 45pt e altura 39pt,
 * alternando ponta pra cima e ponta pra baixo; a faixa seguinte entra defasada
 * meia base. O contraste é de ~6/255 — some na leitura e só dá textura.
 *
 * Os triângulos saem AGRUPADOS POR TOM: um `<Path>` por tom com vários
 * subpaths, em vez de ~600 `<Polygon>` por página. Mesmo desenho, uma fração
 * do custo de render e do tamanho do arquivo.
 */
const BAND_H = 39;
const TRI_HALF = 22.5;
const TONES = [
  "#0D0D0D",
  "#0E0E0E",
  "#0F0F0F",
  "#101010",
  "#111111",
  "#121212",
  "#131313",
  "#141414",
];

/** Sorteio determinístico do tom de cada triângulo (mesmo PDF toda vez). */
function toneAt(row: number, col: number): number {
  let h = Math.imul(row + 1013, 374761393) ^ Math.imul(col + 7919, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % TONES.length;
}

function buildPattern(w: number, h: number): string[] {
  const buckets: string[][] = TONES.map(() => []);
  const rows = Math.ceil(h / BAND_H) + 2;
  const cols = Math.ceil(w / TRI_HALF) + 3;
  const n = (v: number) => Math.round(v * 100) / 100;
  const chosen: number[][] = [];
  for (let r = 0; r < rows; r++) {
    chosen[r] = [];
    const y0 = (r - 1) * BAND_H;
    const y1 = y0 + BAND_H;
    for (let c = 0; c < cols; c++) {
      // Vizinho de MESMO tom gruda nos dois triângulos e vira um losango —
      // o modelo não tem isso. Esbarrou no da esquerda ou no de cima, anda um
      // tom; o sorteio continua determinístico.
      let t = toneAt(r, c);
      while (t === chosen[r][c - 1] || t === (chosen[r - 1] ?? [])[c]) {
        t = (t + 1) % TONES.length;
      }
      chosen[r][c] = t;

      const x = (c - 1) * TRI_HALF;
      // (c+r) ímpar = ponta pra baixo; par = ponta pra cima. É a defasagem de
      // meia base entre faixas vizinhas, conferida no modelo.
      const down = ((c + r) & 1) === 1;
      buckets[t].push(
        down
          ? `M${n(x - TRI_HALF)} ${n(y0)}L${n(x + TRI_HALF)} ${n(y0)}L${n(x)} ${n(y1)}Z`
          : `M${n(x)} ${n(y0)}L${n(x + TRI_HALF)} ${n(y1)}L${n(x - TRI_HALF)} ${n(y1)}Z`,
      );
    }
  }
  return buckets.map((b) => b.join(""));
}

const PATTERN = buildPattern(PAGE_W, PAGE_H);

/**
 * Fundo de toda página: mosaico + filete amarelo no topo. Vai como PRIMEIRO
 * filho da `<Page>` (pinta por baixo) e com `fixed` pra repetir nas quebras.
 *
 * O `position: absolute` de um filho direto de `<Page>` no @react-pdf é
 * relativo à BORDA da página, não à caixa de padding — por isso `top: 0` cola
 * no topo mesmo com a página toda padded. (Conferido renderizando.)
 */
export function CoreDocBackdrop() {
  return (
    <View
      fixed
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: PAGE_W,
        height: PAGE_H,
      }}
    >
      <Svg width={PAGE_W} height={PAGE_H} viewBox={`0 0 ${PAGE_W} ${PAGE_H}`}>
        {PATTERN.map((d, i) => (
          <Path key={TONES[i]} d={d} fill={TONES[i]} />
        ))}
      </Svg>
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: PAGE_W,
          height: 4,
          backgroundColor: DOC.yellow,
        }}
      />
    </View>
  );
}

/** Cabeçalho do miolo: lockup pequeno à esquerda, marca à direita. */
export function CoreDocHeader() {
  return (
    // A moldura precisa ser absoluta e do tamanho da página: filho absoluto
    // se posiciona pelo PAI, e um View solto no fluxo levaria o cabeçalho
    // junto com o texto página abaixo.
    <View
      fixed
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: PAGE_W,
        height: PAGE_H,
      }}
    >
      <View style={{ position: "absolute", top: 34.5, left: DOC_MARGIN }}>
        <CoreLockup width={81.75} />
      </View>
      <Text
        style={{
          ...docStyles.brandMark,
          fontSize: 7.5,
          position: "absolute",
          top: 46.5,
          right: DOC_MARGIN,
        }}
      >
        CORE — BRL LABS
      </Text>
    </View>
  );
}

/** Rodapé do miolo: filete, assinatura à esquerda, contexto + página à direita. */
export function CoreDocFooter({
  left,
  right,
}: {
  left: string;
  /** Recebe o par `(pageNumber, totalPages)` e devolve o texto da direita. */
  right: (page: number, total: number) => string;
}) {
  return (
    <View fixed style={docStyles.footer}>
      <Text>{left}</Text>
      <Text
        style={docStyles.footerPage}
        render={({ pageNumber, totalPages }) => right(pageNumber, totalPages)}
      />
    </View>
  );
}

/** Assinatura do pé da capa, com os pontos em amarelo como no modelo. */
export function CoreTagline() {
  return (
    <Text style={docStyles.coverTagline}>
      Clareza <Text style={docStyles.dot}>·</Text> Organização{" "}
      <Text style={docStyles.dot}>·</Text> Resultado{" "}
      <Text style={docStyles.dot}>·</Text> Escala
    </Text>
  );
}

/**
 * Pastilha amarela redonda com o número dentro — a coluna "Prio" da tabela de
 * hipóteses. 18×18pt no modelo, texto na cor do fundo da página.
 */
export function DocBadge({ children }: { children: number | string }) {
  return (
    <View style={docStyles.badge}>
      <Text style={docStyles.badgeText}>{children}</Text>
    </View>
  );
}

/** Losango amarelo que abre cada item de lista no modelo. */
export function DocBullet() {
  return (
    <Svg width={8} height={8} viewBox="0 0 8 8" style={docStyles.bulletDiamond}>
      <Polygon points="4,0 8,4 4,8 0,4" fill={DOC.yellow} />
    </Svg>
  );
}

// ── Estilos ───────────────────────────────────────────────────────────
export const docStyles = StyleSheet.create({
  /**
   * Página do miolo: o topo abre depois do cabeçalho fixo (o lockup termina
   * em 66pt) e o pé para antes do rodapé fixo (filete em 787pt).
   *
   * `lineHeight` NÃO entra aqui — herdado, ele zera a altura do rodapé (View
   * absoluto em row) e some com ele. Cada estilo de texto carrega o seu.
   */
  page: {
    backgroundColor: DOC.bg,
    color: DOC.text,
    fontSize: 10.2,
    paddingTop: 76.5,
    paddingBottom: 72,
    paddingHorizontal: DOC_MARGIN,
  },
  cover: {
    backgroundColor: DOC.bg,
    color: DOC.text,
    fontSize: 10.2,
  },

  // Capa ───────────────────────────────────────────────────────────────
  coverLockup: { position: "absolute", top: 63, left: DOC_MARGIN },
  coverBrand: { position: "absolute", top: 76, right: DOC_MARGIN },
  coverTitleBlock: {
    position: "absolute",
    top: 383,
    left: DOC_MARGIN,
    right: DOC_MARGIN,
  },
  coverDash: { width: 62, height: 5, backgroundColor: DOC.yellow },
  coverTitle: {
    marginTop: 23,
    fontSize: 34,
    fontWeight: 700,
    color: DOC.white,
    lineHeight: 1.1,
  },
  coverSubtitle: {
    marginTop: 19,
    fontSize: 13,
    color: DOC.coverSubtitle,
    lineHeight: 1.3,
  },
  coverFoot: {
    position: "absolute",
    bottom: 55,
    left: DOC_MARGIN,
    right: DOC_MARGIN,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  coverMetaLine: { fontSize: 9.49, color: DOC.coverMeta, lineHeight: 1.65 },
  coverMetaLabel: { fontWeight: 700, color: DOC.white },
  coverTagline: { fontSize: 8, color: DOC.tagline, marginBottom: 4 },
  /** O "·" que separa os campos da capa sai amarelo no modelo. */
  dot: { color: DOC.yellow },

  // Marca ──────────────────────────────────────────────────────────────
  brandMark: {
    fontSize: 8,
    fontWeight: 700,
    color: DOC.yellow,
    letterSpacing: 2,
    lineHeight: 1,
  },

  // Títulos ────────────────────────────────────────────────────────────
  h1: {
    fontSize: 19,
    fontWeight: 700,
    color: DOC.white,
    lineHeight: 1.2,
    marginBottom: 14.4,
  },
  /** Complemento na mesma linha do h1 — "(semanas 1-4)". */
  h1Note: { fontSize: 11, fontWeight: 400, color: DOC.muted },
  /** Trecho amarelo dentro do h1 — o nome do pilar em "OKR — Operação". */
  h1Accent: { color: DOC.yellow },
  /** h2 com a barrinha amarela à esquerda. */
  h2Row: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  h2Bar: {
    width: 6,
    height: 14,
    backgroundColor: DOC.yellow,
    marginRight: 9.8,
  },
  h2: { fontSize: 13, fontWeight: 700, color: DOC.white, lineHeight: 1.2 },
  /** Rótulo amarelo em caixa alta espaçada — "SEMANA 3", nome da fase no card. */
  eyebrow: {
    fontSize: 9,
    fontWeight: 700,
    color: DOC.yellow,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    lineHeight: 1.2,
  },
  eyebrowSmall: {
    fontSize: 7.5,
    fontWeight: 700,
    color: DOC.yellow,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    lineHeight: 1.2,
  },

  // Corpo ──────────────────────────────────────────────────────────────
  /**
   * ATENÇÃO: todo estilo com `lineHeight` precisa declarar o `fontSize` NO
   * MESMO objeto. O @react-pdf resolve o entrelinhamento contra o fontSize
   * PRÓPRIO do nó — herdado não conta — e, na falta dele, usa o default de
   * 18pt: `lineHeight: 1.47` sem fontSize sai com 26.4pt de entrelinha.
   */
  body: { fontSize: 10.2, lineHeight: 1.47 },
  /** Texto da ação da semana — mesmo corpo, um tom mais claro que o `body`. */
  action: { fontSize: 10.2, color: DOC.action, lineHeight: 1.47 },
  para: {
    fontSize: 10.2,
    lineHeight: 1.47,
    marginBottom: 8,
    textAlign: "justify",
  },

  // Lista com losango ──────────────────────────────────────────────────
  bulletRow: { flexDirection: "row" },
  /** Calha de 17pt: é a distância da margem (51pt) ao texto (68pt). */
  bulletGutter: { width: 17 },
  bulletDiamond: { marginLeft: 2, marginTop: 6 },
  bulletBody: { flex: 1 },
  /** "Dono: ... · Entregável: ..." sob a ação. */
  metaLine: {
    marginTop: 3.75,
    fontSize: 8.6,
    color: DOC.meta,
    lineHeight: 1.49,
  },
  metaLabel: { fontWeight: 700, color: DOC.label },

  // Painéis ────────────────────────────────────────────────────────────
  /** Callout do critério de avanço: painel com borda amarela à esquerda. */
  callout: {
    marginTop: 14,
    backgroundColor: DOC.panel,
    borderRadius: 6,
    borderLeftWidth: 4,
    borderLeftColor: DOC.yellow,
    padding: 18,
  },
  cardTitle: {
    marginTop: 6.6,
    fontSize: 10.2,
    fontWeight: 700,
    color: DOC.white,
    lineHeight: 1.47,
  },
  /** Corpo do cartão ("Mitigação: ...") — mais apagado que o do callout. */
  panelBody: {
    marginTop: 6.25,
    fontSize: 9.19,
    color: DOC.textPanel,
    lineHeight: 1.47,
    textAlign: "justify",
  },
  /** Corpo do callout — mesmo corpo do painel, no tom do texto narrativo. */
  calloutBody: {
    marginTop: 6.75,
    fontSize: 9.19,
    color: DOC.text,
    lineHeight: 1.47,
    textAlign: "justify",
  },
  panelLabel: { fontWeight: 700, color: DOC.yellow },
  /** Declaração em destaque na abertura do callout (o "Objetivo" do OKR). */
  calloutLead: {
    marginTop: 12,
    fontSize: 11.5,
    fontWeight: 700,
    color: DOC.white,
    lineHeight: 1.5,
  },
  /** Complemento do callout sob a declaração. */
  calloutNote: {
    marginTop: 12,
    fontSize: 10.2,
    color: DOC.panelMeta,
    lineHeight: 1.47,
  },
  calloutNoteLabel: { fontWeight: 700, color: DOC.white },

  /**
   * Cartão de conteúdo: painel com fio de 1pt em volta — o cartão de KR do
   * OKR e o de risco do plano de 16 semanas. O respiro de cima e de baixo é
   * menor que o das laterais, como nos modelos.
   */
  cardBordered: {
    marginBottom: 13.5,
    backgroundColor: DOC.panel,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: DOC.cardBorder,
    paddingVertical: 13.5,
    paddingHorizontal: 18,
  },
  /** Fila de cartões lado a lado (2-up / 3-up), todos da mesma altura. */
  cardRow: { flexDirection: "row", gap: 12.75 },
  /** Cartão de destaque: rótulo cinza em cima, valor amarelo embaixo. */
  cardStat: {
    flex: 1,
    backgroundColor: DOC.panel,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: DOC.cardBorder,
    paddingVertical: 12,
    paddingHorizontal: 15,
  },
  cardStatLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    color: DOC.cardLabel,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    lineHeight: 1.2,
  },
  cardStatValue: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: 700,
    color: DOC.yellow,
    lineHeight: 1.2,
  },
  /** Contador compacto do relatório de evolução ("Concluídas: 3"). */
  cardCount: {
    flexDirection: "row",
    alignItems: "baseline",
    backgroundColor: DOC.panel,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: DOC.cardBorder,
    paddingVertical: 9,
    paddingHorizontal: 15,
  },
  cardCountLabel: { fontSize: 9, color: DOC.coverMeta, lineHeight: 1.2 },
  cardCountValue: {
    marginLeft: 5.6,
    fontSize: 12,
    fontWeight: 700,
    color: DOC.yellow,
    lineHeight: 1.2,
  },

  /** Cabeçalho do cartão de KR: rótulo amarelo + declaração com recuo pendente. */
  krRow: { flexDirection: "row" },
  krLabel: {
    fontSize: 10.2,
    fontWeight: 700,
    color: DOC.yellow,
    lineHeight: 1.47,
    marginRight: 5,
  },
  krTitle: {
    flex: 1,
    fontSize: 10.2,
    fontWeight: 700,
    color: DOC.white,
    lineHeight: 1.47,
  },

  /** Trinca de mini-cartões dentro do cartão (Baseline / Alvo / Prazo). */
  miniRow: { flexDirection: "row", gap: 11.25, marginTop: 10.5 },
  miniCard: {
    flex: 1,
    backgroundColor: DOC.panelAlt,
    borderRadius: 4,
    padding: 9.75,
  },
  miniBody: {
    marginTop: 6,
    fontSize: 8.6,
    color: DOC.panelData,
    lineHeight: 1.49,
  },
  /** Linha de metadado do pé do cartão ("Como medir: ..."). */
  panelMetaLine: {
    marginTop: 9,
    fontSize: 8.6,
    color: DOC.panelData,
    lineHeight: 1.49,
  },
  panelMetaLabel: { fontWeight: 700, color: DOC.white },

  // Tabela ─────────────────────────────────────────────────────────────
  /**
   * Cabeçalho em caixa alta amarela sobre fio amarelo; cada linha fecha com
   * um fio `tableRule` e as linhas pares ganham o fundo `zebra`.
   */
  tableHead: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: DOC.yellow,
  },
  tableHeadCell: {
    fontSize: 7.5,
    fontWeight: 700,
    color: DOC.yellow,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    lineHeight: 1.2,
    paddingVertical: 8,
    paddingHorizontal: 7,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: DOC.rule,
  },
  tableRowAlt: { backgroundColor: DOC.zebra },
  tableCell: {
    fontSize: 8.6,
    color: DOC.text,
    lineHeight: 1.48,
    paddingVertical: 8,
    paddingHorizontal: 7,
  },
  /** Célula de valor-chave: branca e em negrito. */
  tableCellStrong: {
    fontSize: 9,
    fontWeight: 700,
    color: DOC.white,
    lineHeight: 1.48,
    paddingVertical: 8,
    paddingHorizontal: 7,
  },
  /** Célula que hospeda a pastilha de prioridade — centraliza o círculo. */
  tableCellBadge: {
    paddingVertical: 8,
    paddingHorizontal: 7,
    alignItems: "center",
  },
  badge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: DOC.yellow,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontSize: 9,
    fontWeight: 700,
    color: DOC.bg,
    lineHeight: 1.2,
  },

  // Rodapé ─────────────────────────────────────────────────────────────
  footer: {
    position: "absolute",
    bottom: 38,
    left: DOC_MARGIN,
    right: DOC_MARGIN,
    borderTopWidth: 1,
    borderTopColor: DOC.rule,
    paddingTop: 8,
    fontSize: 7.5,
    color: DOC.footer,
    // Sem `lineHeight` aqui: num View absoluto em row o @react-pdf zera a
    // altura e o rodapé some do PDF inteiro, sem erro nenhum.
    flexDirection: "row",
    justifyContent: "space-between",
  },
  footerPage: { fontWeight: 700, color: DOC.yellow },
});

/** Família da marca — some pra Helvetica em Node (ver `core-deck-base`). */
export { FONT };
