import { descreverHeranca, type ResumoHeranca } from "@/hooks/useHerancaResponsabilidades";

/**
 * Exclusão de membro da equipe interna (Hub › Usuários › Equipe › lixeira).
 *
 * A edge function `delete-user` com `scope: "staff"` chama
 * `public.offboard_staff_user` com quem herda (`successorId`): o que é da
 * empresa passa para essa pessoa, o que é pessoal sai. Aqui fica o tipo do
 * resumo devolvido e o texto do toast.
 */

/** Contagens devolvidas por `offboard_staff_user` (via delete-user, scope staff). */
export type ResumoExclusaoEquipe = ResumoHeranca &
  Partial<{
    gestor: boolean;
    core_participacoes: number;
    links_agendamento: number;
    pools: number;
    especialidades: number;
    bloqueios_agenda: number;
    cronograma_cs: number;
    match_equipes: number;
    reunioes_historico: number;
    papeis: number;
    empresas_vinculadas: number;
  }>;

/**
 * "Rafael foi excluído(a) da equipe. Ana ficou com 3 empresas e 2 tarefas."
 * Sem herança (nada estava com a pessoa), só a primeira frase.
 */
export function descreverExclusaoEquipe(nome: string, r: ResumoExclusaoEquipe): string {
  const base = `${nome} foi excluído(a) da equipe`;
  const heranca = descreverHeranca(r);
  return heranca ? `${base}. ${heranca}.` : base;
}
