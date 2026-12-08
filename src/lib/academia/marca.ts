/**
 * Cores da marca em HEX — o único lugar do produto onde isso é aceitável.
 *
 * A regra da Academia é que cor sai de token CSS (`.academia-theme` em
 * `index.css`), para haver um ponto único de rebrand. `canvas-confetti` desenha
 * num `<canvas>`, não em CSS: ele não enxerga variável nenhuma e só aceita hex.
 *
 * Por isso os valores ficam isolados aqui, e não espalhados na chamada. Se a
 * marca mudar, é este arquivo mais o bloco do tema — dois lugares, ambos
 * óbvios.
 */

/** Verde da marca, um tom claro para dar contraste no ar, e os cinzas do logo. */
export const ACADEMIA_CONFETTI_COLORS = [
  "#233f26", // verde da marca
  "#3d6b43", // mesmo tom, mais claro — o escuro sozinho some contra fundo claro
  "#686868", // cinza claro do logo
  "#b8c9bb", // verde acinzentado, para o confete não virar um bloco só
];
