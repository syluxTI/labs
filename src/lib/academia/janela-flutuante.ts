/**
 * A geometria do vídeo flutuante — mover, redimensionar e não deixar sumir.
 *
 * Vive fora do componente porque é aqui que mora o que pode dar errado: uma
 * conta de ancoragem trocada faz a janela ESCAPULIR sob o cursor ao arrastar a
 * borda esquerda, e uma janela guardada com a posição de um monitor grande
 * reabre fora da tela num notebook — invisível, e sem como trazer de volta.
 * Dentro do JSX nada disso é testável.
 */

export interface Janela {
  /** Canto superior esquerdo, em px do viewport. */
  x: number;
  y: number;
  /** A largura manda: a altura sai dela pela proporção do vídeo. */
  largura: number;
}

export interface Viewport {
  largura: number;
  altura: number;
}

/** Direções de redimensionamento, no padrão dos pontos cardeais. */
export type Direcao = "n" | "s" | "e" | "o" | "ne" | "no" | "se" | "so";

export const LARGURA_MIN = 220;
export const LARGURA_MAX = 860;

/** 16:9, a proporção do player. */
const PROPORCAO = 9 / 16;

/** Respiro na borda: a janela nunca encosta na quina da tela. */
const MARGEM = 8;

export const limitarLargura = (l: number) =>
  Math.min(LARGURA_MAX, Math.max(LARGURA_MIN, Math.round(l)));

/**
 * A altura total: o vídeo mais a barrinha de título.
 *
 * `alturaCabecalho` entra por parâmetro em vez de constante porque ela muda com
 * a fonte e o zoom do navegador — chumbá-la faria a janela sair alguns pixels
 * para fora da tela em quem usa zoom.
 */
export const alturaDe = (largura: number, alturaCabecalho: number) =>
  Math.round(largura * PROPORCAO) + alturaCabecalho;

/**
 * Traz a janela para dentro da tela.
 *
 * Deixa sempre a barra de título alcançável: uma janela arrastada para fora
 * pela borda de baixo ficaria com o cabeçalho invisível, e sem cabeçalho não
 * há como arrastá-la de volta. A largura também é limitada aqui — reabrir num
 * monitor menor não pode deixar o vídeo maior que a tela.
 */
export function prenderNaTela(
  janela: Janela,
  viewport: Viewport,
  alturaCabecalho: number,
): Janela {
  const largura = Math.min(limitarLargura(janela.largura), viewport.largura - MARGEM * 2);
  const altura = alturaDe(largura, alturaCabecalho);

  return {
    largura,
    x: Math.min(Math.max(janela.x, MARGEM), Math.max(MARGEM, viewport.largura - largura - MARGEM)),
    y: Math.min(Math.max(janela.y, MARGEM), Math.max(MARGEM, viewport.altura - altura - MARGEM)),
  };
}

/** Onde a janela nasce: canto inferior direito, como estava antes de ser móvel. */
export function janelaInicial(viewport: Viewport, alturaCabecalho: number): Janela {
  const largura = limitarLargura(viewport.largura < 640 ? 304 : 352);
  const altura = alturaDe(largura, alturaCabecalho);
  return prenderNaTela(
    { largura, x: viewport.largura - largura - 16, y: viewport.altura - altura - 16 },
    viewport,
    alturaCabecalho,
  );
}

const PUXA_OESTE: Direcao[] = ["o", "no", "so"];
const PUXA_NORTE: Direcao[] = ["n", "ne", "no"];

/**
 * Aplica um arraste de borda.
 *
 * A largura é a única coisa que o arraste muda: a altura vem da proporção, para
 * o vídeo nunca ficar com tarja preta em cima ou dos lados. Arrastar uma borda
 * horizontal usa `dx`; uma borda vertical usa `dy` convertido pela proporção,
 * senão puxar a borda de baixo mexeria mais devagar que puxar a da direita.
 *
 * A ANCORAGEM é o detalhe que se sente: puxando a borda esquerda, quem tem que
 * ficar parada é a DIREITA. Sem isso a janela anda junto com o cursor e o
 * redimensionamento vira um empurra-empurra.
 */
export function redimensionar(
  janela: Janela,
  direcao: Direcao,
  dx: number,
  dy: number,
  viewport: Viewport,
  alturaCabecalho: number,
): Janela {
  const puxaOeste = PUXA_OESTE.includes(direcao);
  const puxaNorte = PUXA_NORTE.includes(direcao);
  const soVertical = direcao === "n" || direcao === "s";

  const delta = soVertical
    ? (puxaNorte ? -dy : dy) / PROPORCAO
    : puxaOeste
      ? -dx
      : dx;

  const largura = limitarLargura(janela.largura + delta);
  const alturaAntes = alturaDe(janela.largura, alturaCabecalho);
  const alturaDepois = alturaDe(largura, alturaCabecalho);

  return prenderNaTela(
    {
      largura,
      x: puxaOeste ? janela.x + (janela.largura - largura) : janela.x,
      y: puxaNorte ? janela.y + (alturaAntes - alturaDepois) : janela.y,
    },
    viewport,
    alturaCabecalho,
  );
}

const CHAVE = "academia:janela-video";

/**
 * A posição sobrevive à sessão — o aluno pediu que o vídeo "fique" onde ele
 * botou. Falhas de leitura são engolidas de propósito: `localStorage` lança em
 * navegação privada em alguns navegadores, e perder a posição guardada não
 * pode derrubar a aula.
 */
export function lerJanela(): Janela | null {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return null;
    const j = JSON.parse(bruto);
    if (
      typeof j?.x !== "number" ||
      typeof j?.y !== "number" ||
      typeof j?.largura !== "number" ||
      !Number.isFinite(j.x) ||
      !Number.isFinite(j.y) ||
      !Number.isFinite(j.largura)
    ) {
      return null;
    }
    return { x: j.x, y: j.y, largura: j.largura };
  } catch {
    return null;
  }
}

export function gravarJanela(janela: Janela): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(janela));
  } catch {
    /* sem espaço ou sem permissão: a janela só não persiste. */
  }
}
