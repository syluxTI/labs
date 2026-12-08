import type { Avaliacao } from "@/hooks/academia/useAcademiaAvaliacoes";

/**
 * O piso de aprovação de uma PROVA, em %.
 *
 * Prova aprova a partir de 60. Vive aqui em vez de solto na tela porque a mesma
 * regra está no banco (`ck_academia_prova_corte_minimo`, migração
 * 20260921120000) e as duas precisam dizer o mesmo número: a tela que anuncia
 * "mínimo 70%" para uma prova cadastrada com 60 manda o aluno refazer uma prova
 * que ele já passou.
 */
export const CORTE_MINIMO_PROVA = 60;

/**
 * A nota de corte que vale para esta avaliação, em %.
 *
 * Espelha `academia.submit_tentativa`: `passing_score` nulo é "vale
 * participação — enviar aprova", e devolve `null`. A exceção é a PROVA, onde
 * nulo nunca deveria existir (o CHECK impede desde 20260921120000) mas ainda
 * pode chegar de um cache velho ou de uma linha lida antes da migração: aí o
 * piso responde, em vez de a tela prometer aprovação automática.
 */
export function notaDeCorte(
  avaliacao: Pick<Avaliacao, "kind" | "passing_score">,
): number | null {
  if (avaliacao.kind !== "prova") return avaliacao.passing_score;
  return Math.max(avaliacao.passing_score ?? CORTE_MINIMO_PROVA, CORTE_MINIMO_PROVA);
}

/** "mínimo 60%" — o mesmo texto em toda tela que fala de nota. */
export function textoDoCorte(
  avaliacao: Pick<Avaliacao, "kind" | "passing_score">,
): string | null {
  const corte = notaDeCorte(avaliacao);
  return corte == null ? null : `mínimo ${corte}%`;
}
