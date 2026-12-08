/**
 * A onda do XMB — a matemática, fora do componente.
 *
 * O fundo do PlayStation 3 é feito de fitas translúcidas que se cruzam e
 * derivam devagar. O que dá o entrelaçamento é cada fita ser uma SOMA de senos
 * com frequências diferentes: com um seno só, as fitas ficam paralelas e o
 * efeito morre — vira listra ondulada, não onda.
 *
 * Vive aqui, e não no componente, por duas razões que quebram em silêncio:
 * a fita escapar da faixa reservada e sangrar por cima do título, e o tempo
 * crescer sem limite até o `float` perder precisão. As duas viram teste.
 *
 * Ressalva honesta: isto não é a onda da Sony. Aquela é um shader procedural
 * específico. Aqui está o CARÁTER dela — fitas sobrepostas, deriva lenta,
 * brilho leitoso —, não uma cópia.
 */

export interface Componente {
  /** Quantas ondulações ao longo da largura. */
  frequencia: number;
  /** Peso desta componente na soma. */
  amplitude: number;
  /** Deslocamento inicial, para as fitas não nascerem alinhadas. */
  fase: number;
}

export interface Fita {
  /** As três componentes que, somadas, dão o traçado. */
  componentes: Componente[];
  /** Onde a fita repousa dentro da faixa, de 0 (topo) a 1 (base). */
  centro: number;
  /** Espessura em fração da faixa. */
  espessura: number;
  /** Opacidade do branco. */
  opacidade: number;
  /** Velocidade da deriva. Sinais opostos fazem as fitas se cruzarem. */
  velocidade: number;
}

/**
 * As seis fitas — finas e quase transparentes.
 *
 * Opacidades de 5,5% a 8,5% e espessuras de 2,4% a 5,5% da faixa. Parece
 * pouco, e é de propósito: a composição `lighter` SOMA as fitas onde elas se
 * cruzam, então o que se vê nos encontros é bem mais que o valor de cada uma.
 * Com os valores anteriores (18–34%) os cruzamentos chegavam a 68% de branco,
 * e isso atravessado no título derrubava o contraste dele para 1,66:1.
 *
 * As frequências são INTEIRAS de propósito: assim todas fecham um ciclo
 * completo na largura do cartão, e a onda não tem emenda visível na borda
 * direita. É a mesma disciplina que a varredura da aurora usa em `index.css`.
 *
 * As velocidades misturam sinais para as fitas se cruzarem em vez de andarem
 * em bloco — é o cruzamento que faz a imagem parecer líquida.
 */
export const FITAS: Fita[] = [
  {
    componentes: [
      { frequencia: 1, amplitude: 1, fase: 0 },
      { frequencia: 2, amplitude: 0.45, fase: 1.1 },
      { frequencia: 3, amplitude: 0.2, fase: 2.6 },
    ],
    centro: 0.40, espessura: 0.055, opacidade: 0.085, velocidade: 0.10,
  },
  {
    componentes: [
      { frequencia: 1, amplitude: 0.9, fase: 2.2 },
      { frequencia: 3, amplitude: 0.35, fase: 0.4 },
      { frequencia: 2, amplitude: 0.25, fase: 3.9 },
    ],
    centro: 0.50, espessura: 0.045, opacidade: 0.075, velocidade: -0.07,
  },
  {
    componentes: [
      { frequencia: 2, amplitude: 0.8, fase: 1.7 },
      { frequencia: 1, amplitude: 0.5, fase: 4.3 },
      { frequencia: 4, amplitude: 0.18, fase: 0.9 },
    ],
    centro: 0.56, espessura: 0.038, opacidade: 0.080, velocidade: 0.13,
  },
  {
    componentes: [
      { frequencia: 1, amplitude: 1, fase: 3.4 },
      { frequencia: 2, amplitude: 0.3, fase: 5.1 },
      { frequencia: 5, amplitude: 0.12, fase: 1.4 },
    ],
    centro: 0.62, espessura: 0.032, opacidade: 0.065, velocidade: -0.11,
  },
  {
    componentes: [
      { frequencia: 2, amplitude: 0.7, fase: 0.6 },
      { frequencia: 3, amplitude: 0.4, fase: 2.9 },
      { frequencia: 1, amplitude: 0.6, fase: 5.6 },
    ],
    centro: 0.34, espessura: 0.028, opacidade: 0.060, velocidade: 0.16,
  },
  {
    componentes: [
      { frequencia: 3, amplitude: 0.6, fase: 4.8 },
      { frequencia: 1, amplitude: 0.8, fase: 1.9 },
      { frequencia: 2, amplitude: 0.3, fase: 0.2 },
    ],
    centro: 0.68, espessura: 0.024, opacidade: 0.055, velocidade: -0.05,
  },
];

/**
 * O ritmo geral, num número só.
 *
 * As velocidades por fita são a PROPORÇÃO entre elas — é o que faz umas
 * cruzarem as outras. O compasso de todas fica aqui, senão cada ajuste de
 * ritmo vira seis edições e a proporção se perde no caminho.
 *
 * Com 2,5, uma fita fecha uma volta em ~25s. Antes eram ~60s, o que na tela
 * lia como parada.
 */
export const VELOCIDADE = 2.5;

/**
 * O período em que TODAS as fitas voltam ao estado inicial.
 *
 * Com frequências inteiras e a deriva medida em ciclos por segundo, cada fita
 * fecha em `1 / |velocidade|`. O período comum é o mínimo múltiplo desses
 * tempos — mas não precisa ser exato: basta um número grande o bastante para o
 * `t` não crescer indefinidamente, e múltiplo de 2π para o seno não saltar.
 *
 * É isso que impede a onda de começar a tremer depois de horas com a aba
 * aberta, quando o `float` de 64 bits já perdeu resolução nas casas decimais.
 */
export const PERIODO = 2 * Math.PI * 100;

/** Reduz o tempo ao período, sem alterar o desenho. */
export const tempoReduzido = (t: number) => t % PERIODO;

/**
 * A queda da onda ao atravessar a faixa, em fração da altura.
 *
 * É o que a põe na DIAGONAL: as fitas entram em cima à esquerda e saem
 * embaixo à direita. Feito na matemática e não girando o canvas — rotacionar
 * uma faixa dentro de um contêiner recortado deixa triângulos vazios nas
 * quinas, e obrigaria a desenhar bem mais área do que se vê.
 */
const INCLINACAO = 0.72;

/** Largura do empurrão, em fração da largura da faixa. */
const ALCANCE = 0.13;

/**
 * O empurrão do cursor, em `x`.
 *
 * Gaussiana e não degrau: o efeito precisa nascer e morrer sem borda, senão a
 * fita ganha um bico onde o empurrão começa. `forca` já vem suavizada no tempo
 * por `decairForca`, então este cálculo é só a forma no espaço.
 *
 * Positivo empurra a fita PARA BAIXO — para longe do cursor, que vem de cima,
 * onde está o título.
 */
export function empurrao(x: number, cursorX: number | null, forca: number): number {
  if (cursorX === null || forca === 0) return 0;
  const d = (x - cursorX) / ALCANCE;
  return forca * Math.exp(-d * d);
}

/**
 * Aproxima a força atual do alvo.
 *
 * Existe para o efeito não cortar seco quando o ponteiro sai: sem isto a fita
 * volta ao lugar num quadro, e o que se vê é um estalo. A constante de tempo é
 * ~0,25s, e o passo é normalizado por `dt` para o resultado não depender da
 * taxa de quadros da máquina.
 */
export function decairForca(atual: number, alvo: number, dt: number): number {
  if (dt <= 0) return atual;
  const fator = 1 - Math.exp(-dt / 0.25);
  return atual + (alvo - atual) * Math.min(1, fator);
}

/** Quanto o cursor empurra, em fração da amplitude disponível. */
export const FORCA_DO_CURSOR = 0.55;

/** Abaixo disto o empurrão é imperceptível e o estado zera de vez. */
const LIMIAR = 0.002;

/** Onde o empurrão está sendo aplicado, e com que força. */
export interface Empurrao {
  /** `null` = nenhum empurrão em curso. */
  x: number | null;
  forca: number;
}

export const SEM_EMPURRAO: Empurrao = { x: null, forca: 0 };

/**
 * Avança o empurrão um quadro.
 *
 * ESTA FUNÇÃO EXISTE POR CAUSA DE UM BUG. A versão anterior decaía a força mas
 * passava o cursor como `null` assim que ele saía do alcance — e `empurrao()`
 * com cursor nulo devolve zero na hora, seja qual for a força. O decaimento
 * estava lá e nunca era usado: a onda voltava à posição de origem num quadro,
 * de forma brusca.
 *
 * A correção é guardar ONDE o empurrão estava enquanto a força morre. O `x` só
 * é esquecido quando não há mais o que desenhar.
 *
 * A composição virou função pura justamente porque era o pedaço que os testes
 * não cobriam: as duas peças estavam certas isoladas, e erradas juntas.
 */
export function avancarEmpurrao(estado: Empurrao, cursorX: number | null, dt: number): Empurrao {
  const forca = decairForca(estado.forca, cursorX === null ? 0 : FORCA_DO_CURSOR, dt);
  if (forca < LIMIAR && cursorX === null) return SEM_EMPURRAO;
  return { x: cursorX ?? estado.x, forca };
}

/**
 * A altura da fita em `x`, no instante `t`.
 *
 * `x` vai de 0 a 1 (esquerda a direita do cartão) e o retorno também: 0 é o
 * topo da faixa reservada, 1 a base. A soma é NORMALIZADA pelo total das
 * amplitudes, então nenhuma combinação de senos joga a fita para fora — sem
 * isso ela sangraria por cima do título do cartão.
 */
export function alturaDaFita(
  x: number,
  t: number,
  fita: Fita,
  /** Deslocamento extra do cursor. Ver `empurrao`. */
  empurraoLocal = 0,
): number {
  const total = fita.componentes.reduce((s, c) => s + Math.abs(c.amplitude), 0);
  if (total === 0) return centroInclinado(x, fita);

  let soma = 0;
  for (const c of fita.componentes) {
    soma +=
      c.amplitude *
      Math.sin(2 * Math.PI * c.frequencia * x + c.fase + t * fita.velocidade * VELOCIDADE);
  }

  // `soma / total` sozinho já ficaria em [-1, 1] por construção — mas o
  // empurrão do cursor pode estourar isso, e aí a fita sai da faixa. O limite
  // abaixo é o que impede.
  const deslocamento = Math.max(-1, Math.min(1, soma / total + empurraoLocal));

  // O centro DESCE ao longo de x: é a diagonal. A margem é recalculada a partir
  // do centro já inclinado, senão a fita ondularia para fora da faixa nas
  // pontas, onde o centro está mais perto de uma das bordas.
  const centro = centroInclinado(x, fita);
  const margem = Math.min(centro, 1 - centro) * 0.9;
  return centro + deslocamento * margem;
}

/**
 * O centro da fita em `x`, já com a inclinação.
 *
 * Limitado a [0,05, 0,95] para a fita não colar na borda mesmo nas pontas da
 * diagonal — e é ele que mantém a garantia de que a altura final fica em [0,1].
 */
export function centroInclinado(x: number, fita: Fita): number {
  return Math.max(0.05, Math.min(0.95, fita.centro + INCLINACAO * (x - 0.5)));
}

/**
 * Se o laço deve rodar.
 *
 * Separado porque é a lógica que erra CALADA: um laço que continua com a aba
 * escondida, ou com o cartão fora da tela, só aparece como bateria acabando.
 * E é o primeiro laço contínuo do repositório — `cancelAnimationFrame` não
 * aparecia em lugar nenhum antes disto.
 */
export function deveAnimar(opts: {
  semMovimento: boolean;
  visivel: boolean;
  abaOculta: boolean;
}): boolean {
  if (opts.semMovimento) return false;
  if (opts.abaOculta) return false;
  return opts.visivel;
}
