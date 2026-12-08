import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Herança de responsabilidades quando alguém sai da equipe (migration
 * 20261030130000): carteiras, reuniões do Vanguard, chat das empresas, CORE,
 * Academia e tarefas abertas passam para quem o admin escolhe — a empresa
 * nunca fica sem ninguém. Dois caminhos:
 *
 *  - exclusão (Hub › Usuários › Equipe): `delete-user` com `successorId`;
 *  - quem já saiu (sem papel de equipe ou inativo) e ficou com empresas:
 *    aviso em Admin › Carteiras → `reatribuir_responsabilidades`.
 */

export interface EmpresaResponsabilidade {
  id: string;
  nome: string;
  /** Papéis na carteira (company_team_members): consultant, cs, commercial, support. */
  papeis: string[];
  principal: boolean;
  /** Reuniões do Vanguard em que a pessoa é host (a carteira do consultor). */
  reunioes: number;
}

export interface Responsabilidades {
  /** Papel que quem herda deve ter (null = qualquer um da equipe). */
  papel: "consultant" | "cs" | null;
  empresas: EmpresaResponsabilidade[];
  chat_empresas: number;
  core_engajamentos: number;
  core_ciclos: number;
  academia_matriculas: number;
  tarefas: number;
  reunioes_futuras: number;
  tem_responsabilidades: boolean;
}

export interface ResponsabilidadePendente {
  user_id: string;
  nome: string;
  email: string | null;
  /** inativo = ainda tem papel, perfil desativado; sem_acesso = perdeu o papel. */
  situacao: "inativo" | "sem_acesso";
  empresas: number;
  reunioes_futuras: number;
}

/** O que passou para quem herda (devolvido pelas funções SQL). */
export type ResumoHeranca = Partial<{
  herdeiro: string;
  empresas: number;
  carteiras: number;
  reunioes_vanguard: number;
  chat_empresas: number;
  core_engajamentos: number;
  core_ciclos: number;
  academia_matriculas: number;
  tarefas: number;
}>;

// RPCs novas, ainda fora dos tipos gerados do Supabase.
function rpc<T>(
  fn: string,
  args?: Record<string, unknown>,
): Promise<{ data: T | null; error: { message: string } | null }> {
  return (supabase as unknown as { rpc: (f: string, a?: Record<string, unknown>) => Promise<never> }).rpc(fn, args);
}

export const PENDENTES_KEY = ["responsabilidades-pendentes"] as const;

export function useResponsabilidades(userId: string | null) {
  return useQuery({
    queryKey: ["staff-responsabilidades", userId],
    enabled: !!userId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<Responsabilidades> => {
      const { data, error } = await rpc<Responsabilidades>("staff_responsabilidades", {
        p_user_id: userId,
      });
      if (error) throw new Error(error.message);
      return data!;
    },
  });
}

export function useResponsabilidadesPendentes(enabled: boolean) {
  return useQuery({
    queryKey: PENDENTES_KEY,
    enabled,
    queryFn: async (): Promise<ResponsabilidadePendente[]> => {
      const { data, error } = await rpc<ResponsabilidadePendente[]>("responsabilidades_pendentes");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

export function useReatribuirResponsabilidades() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { userId: string; successorId: string }): Promise<ResumoHeranca> => {
      const { data, error } = await rpc<ResumoHeranca>("reatribuir_responsabilidades", {
        p_user_id: vars.userId,
        p_successor_id: vars.successorId,
      });
      if (error) throw new Error(error.message);
      return data ?? {};
    },
    // Mexe em carteiras, reuniões, chat e CORE de várias telas.
    onSuccess: () => qc.invalidateQueries(),
  });
}

/**
 * "Anderson Castro ficou com 3 empresas, 2 ciclos do CORE e 4 tarefas". Só o
 * que de fato passou; sem nada, null.
 */
export function descreverHeranca(r: ResumoHeranca): string | null {
  const plural = (n: number | undefined, um: string, varios: string) =>
    n && n > 0 ? `${n} ${n === 1 ? um : varios}` : null;
  const partes = [
    plural(r.empresas, "empresa", "empresas"),
    plural(r.core_engajamentos, "engajamento do CORE", "engajamentos do CORE"),
    plural(r.core_ciclos, "ciclo do CORE", "ciclos do CORE"),
    plural(r.academia_matriculas, "matrícula da Academia", "matrículas da Academia"),
    plural(r.tarefas, "tarefa", "tarefas"),
  ].filter(Boolean) as string[];
  if (!r.herdeiro || partes.length === 0) return null;
  const lista =
    partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
  return `${r.herdeiro} ficou com ${lista}`;
}
