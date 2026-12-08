/**
 * O palco da Academia: quais laterais estão na tela.
 *
 * São duas colunas de moldura em volta do conteúdo — a navegação do produto, à
 * esquerda, e o índice do curso, à direita. Cada uma já se recolhe sozinha; o
 * que vive aqui é a RELAÇÃO entre elas, que é o que ninguém consegue guardar na
 * cabeça olhando dois `useState` em arquivos diferentes:
 *
 * - recolher as duas é "foco", e é um estado com nome próprio;
 * - foco COM vídeo aberto é "teatro", e é o único caso em que a aula muda de
 *   tamanho.
 *
 * Fica em módulo puro, e não dentro do provider, porque é justamente a parte
 * que erra calada: um foco que só recolhe metade, ou um teatro que liga numa
 * tela sem vídeo, não quebra nada — só fica errado na tela.
 */

export interface Palco {
  /** A navegação do produto, à esquerda. */
  navVisivel: boolean;
  /** O índice do curso, à direita. */
  indiceAberto: boolean;
}

export const PALCO_PADRAO: Palco = { navVisivel: true, indiceAberto: true };

/**
 * Foco: as duas laterais recolhidas.
 *
 * Derivado, e não um terceiro booleano. Guardar "estáFocado" ao lado dos dois
 * significaria três estados para duas informações, e o dia em que o aluno
 * fecha uma lateral pela mão o terceiro fica mentindo.
 */
export const emFoco = (p: Palco): boolean => !p.navVisivel && !p.indiceAberto;

/**
 * Liga e desliga o foco.
 *
 * Sair devolve as DUAS. Não há memória de qual estava aberta antes de propósito:
 * o botão promete "volta ao normal", e normal é a tela com as duas molduras.
 * Guardar o estado anterior faria o mesmo botão devolver telas diferentes
 * dependendo de como se entrou nele.
 */
export function alternarFoco(p: Palco): Palco {
  return emFoco(p)
    ? { navVisivel: true, indiceAberto: true }
    : { navVisivel: false, indiceAberto: false };
}

/**
 * Teatro: foco COM vídeo aberto.
 *
 * Sem vídeo, recolher as duas laterais é só uma tela limpa — alargar a coluna
 * de texto ali seria piorar a leitura em nome de um modo que não tem o que
 * exibir. É por isso que o teatro pergunta pelo vídeo e o foco não.
 */
export const emTeatro = (p: Palco, videoAberto: boolean): boolean =>
  emFoco(p) && videoAberto;

/* ==========================================================================
 * Persistência
 * ========================================================================== */

/**
 * Duas chaves, e a do índice é a que já existia.
 *
 * Unificar as duas num objeto só seria mais limpo no papel e apagaria a
 * preferência de quem já fechou o índice alguma vez — o valor antigo ficaria
 * órfão numa chave que ninguém mais lê.
 */
export const CHAVE_INDICE = "academia:indice-do-curso";
export const CHAVE_NAV = "academia:navegacao-lateral";

/**
 * O padrão é VISÍVEL nos dois casos, e a comparação é pelo valor "escondido".
 *
 * Assim chave ausente, valor corrompido e `localStorage` indisponível caem
 * todos na tela completa. O contrário — assumir escondido no que não se
 * entende — deixaria o aluno sem navegação por causa de lixo no storage.
 */
export function lerPalco(ler: (chave: string) => string | null): Palco {
  return {
    indiceAberto: ler(CHAVE_INDICE) !== "fechado",
    navVisivel: ler(CHAVE_NAV) !== "escondida",
  };
}

export function gravarPalco(
  palco: Palco,
  gravar: (chave: string, valor: string) => void,
): void {
  gravar(CHAVE_INDICE, palco.indiceAberto ? "aberto" : "fechado");
  gravar(CHAVE_NAV, palco.navVisivel ? "visivel" : "escondida");
}
