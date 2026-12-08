import type { Pilar } from "@/lib/core-methodology";

/**
 * Especialidades dos consultores — espelho do catálogo `shared.specialties`
 * e do mapeamento `shared.specialty_pillars` (migração
 * 20260709180000_consultant_specialties_de_fato). Manter os dois em sincronia.
 *
 * A especialidade é a área de atuação de fato do consultor; o pilar que ela
 * cobre é derivado:
 *
 *   comercial, marketing     → receita
 *   processos                → operacao   (LEGADO — ver abaixo)
 *   rh                       → pessoas
 *   planejamento_estrategico → gestao
 *   financeiro               → financeiro
 *
 * `processos` saiu do seletor (`ESPECIALIDADES_ATIVAS`) mas CONTINUA no tipo e
 * no catálogo. Os dois motivos, porque não é indeciso:
 *
 *   1. A Academia passou a rotear a dor de `processos` para
 *      `planejamento_estrategico` (ver `academia.especialidade_da_area`), e
 *      manter as duas opções lado a lado na tela era o conflito de
 *      nomenclatura que o pedido mandou eliminar.
 *   2. Mas `shared.specialties` é COMPARTILHADA, e consultores do CORE podem
 *      ter `processos` gravado hoje. Tirar do tipo faria
 *      `ESPECIALIDADE_LABELS[e]` devolver `undefined` para essas linhas — a
 *      carteira do consultor mostraria um chip vazio. Some da escolha, segue
 *      sendo lido.
 *
 * `financeiro` é um 5º pilar fora da metodologia de maturidade (que tem 4,
 * ver core-methodology) — mesmo bucket extra que já existe nos slots de
 * Documentos Frios (DocPilar).
 */
export type Especialidade =
  | "comercial"
  | "marketing"
  | "processos"
  | "rh"
  | "planejamento_estrategico"
  | "financeiro";

/** Catálogo COMPLETO, legado incluído. Use para validar/ler o que já existe. */
export const ESPECIALIDADES: readonly Especialidade[] = [
  "comercial",
  "marketing",
  "processos",
  "rh",
  "planejamento_estrategico",
  "financeiro",
] as const;

/**
 * O que a tela OFERECE hoje ao cadastrar um consultor — sem `processos`.
 *
 * Separado de `ESPECIALIDADES` de propósito: aquele responde "isto é uma
 * especialidade válida?" (e `processos` é, em linhas antigas do CORE), este
 * responde "isto pode ser escolhido agora?". Um array só para as duas
 * perguntas faria o seletor ressuscitar `processos` ou a validação recusar
 * dado que está no banco.
 */
export const ESPECIALIDADES_ATIVAS: readonly Especialidade[] = [
  "comercial",
  "marketing",
  "rh",
  "planejamento_estrategico",
  "financeiro",
] as const;

export const ESPECIALIDADE_LABELS: Record<Especialidade, string> = {
  comercial: "Comercial",
  marketing: "Marketing",
  // Legado: fora do seletor, mas ainda rotulado para as linhas que existem.
  processos: "Processos",
  // "RH" virou "Gestão de Pessoas": é o nome que a operação usa para a
  // função do consultor, e é o mesmo rótulo da área de dor `pessoas` na
  // Academia (AREA_LABELS) — duas palavras para a mesma coisa era o que fazia
  // a escolha do consultor parecer conflitante. O SLUG segue `rh`: ele é FK em
  // shared.specialties/specialty_pillars/consultant_specialties e em
  // academia.especialidade_da_area.
  rh: "Gestão de Pessoas",
  planejamento_estrategico: "Planejamento Estratégico",
  financeiro: "Financeiro",
};

/** Pilar coberto por uma especialidade: os 4 da maturidade + financeiro. */
export type PilarEspecialidade = Pilar | "financeiro";

export const ESPECIALIDADE_PILAR: Record<Especialidade, PilarEspecialidade> = {
  comercial: "receita",
  marketing: "receita",
  processos: "operacao",
  rh: "pessoas",
  planejamento_estrategico: "gestao",
  financeiro: "financeiro",
};

export const isEspecialidade = (value: unknown): value is Especialidade =>
  typeof value === "string" &&
  (ESPECIALIDADES as readonly string[]).includes(value);

/** Pilares cobertos por um conjunto de especialidades, sem repetição. */
export function pilaresDeEspecialidades(
  especialidades: readonly Especialidade[],
): PilarEspecialidade[] {
  return [...new Set(especialidades.map((e) => ESPECIALIDADE_PILAR[e]))];
}
