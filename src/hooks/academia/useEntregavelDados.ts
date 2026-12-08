import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { academiaTable, academiaRpc, ACADEMIA_KEY } from "./academiaDb";
import { useMinhaMatricula } from "./useAcademiaJornada";
import {
  cabeNoLimite,
  ehDadosDoEntregavel,
  type DadosDoEntregavel,
} from "@/lib/academia/entregavel-ponte";

const CHAVE = (entregavelId: string, matriculaId: string | null) =>
  [ACADEMIA_KEY, "entregavel-dados", entregavelId, matriculaId] as const;

export interface PreenchimentoDeAluno {
  matricula_id: string;
  aluno: string;
  empresa: string;
  dados: DadosDoEntregavel;
  updated_at: string;
}

export function useEntregavelDados(entregavelId: string | null) {
  const { data: matricula, isLoading: matriculaLoading } = useMinhaMatricula();
  const matriculaId = matricula?.id ?? null;

  const consulta = useQuery({
    queryKey: CHAVE(entregavelId ?? "", matriculaId),
    enabled: Boolean(entregavelId) && Boolean(matriculaId),
    staleTime: 0,
    queryFn: async (): Promise<DadosDoEntregavel> => {
      const { data, error } = await academiaTable("entregavel_dados")
        .select("dados")
        .eq("matricula_id", matriculaId)
        .eq("entregavel_id", entregavelId)
        .maybeSingle();
      if (error) throw error;
      const bruto = (data as { dados?: unknown } | null)?.dados;
      return ehDadosDoEntregavel(bruto) ? bruto : {};
    },
  });

  const erro = (consulta.error as Error | null) ?? null;

  return {
    matriculaId,
    dados: consulta.data ?? {},
    isLoading: matriculaLoading || consulta.isLoading,
    erro,
    naoLeu: Boolean(matriculaId) && !consulta.isLoading && consulta.data === undefined,
    recarregar: consulta.refetch,
    podeEscrever: Boolean(matriculaId) && !erro,
  };
}

export function useGravarEntregavelDados(entregavelId: string | null, matriculaId: string | null) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (dados: DadosDoEntregavel) => {
      if (!entregavelId) throw new Error("Entregável não identificado");
      if (!matriculaId) throw new Error("Sem matrícula ativa: não há onde guardar o preenchimento");
      if (!cabeNoLimite(dados)) throw new Error("O preenchimento ficou grande demais para salvar");

      const { data: userData } = await supabase.auth.getUser();
      const { error } = await academiaTable("entregavel_dados").upsert(
        {
          matricula_id: matriculaId,
          entregavel_id: entregavelId,
          dados,
          updated_by: userData.user?.id ?? null,
        },
        { onConflict: "matricula_id,entregavel_id" },
      );
      if (error) throw error;
      return dados;
    },
    onSuccess: (dados) => {
      qc.setQueryData(CHAVE(entregavelId ?? "", matriculaId), dados);
    },
  });
}

export function usePreenchimentoDeTodos(entregavelId: string | null, habilitado: boolean) {
  return useQuery({
    queryKey: [ACADEMIA_KEY, "entregavel-dados-todos", entregavelId],
    enabled: Boolean(entregavelId) && habilitado,
    queryFn: async (): Promise<PreenchimentoDeAluno[]> => {
      const { data, error } = await academiaRpc("entregavel_dados_todos", {
        p_entregavel_id: entregavelId,
      });
      if (error) throw error;
      return (data ?? []) as PreenchimentoDeAluno[];
    },
  });
}
