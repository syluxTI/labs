/**
 * Análise de Imersão — as duas matrizes que a IA gera ao final da Imersão
 * (edge function `core-analyze-imersao`), persistidas como os artifacts
 * canônicos `matriz_coerencia` e `matriz_validacao`.
 *
 * - `useMatrizCoerencia` / `useMatrizValidacao`: leem o artifact do ciclo.
 * - `useGenerateImersaoAnalise`: dispara a IA (staff) e invalida os artifacts.
 *
 * A tela "Imersão concluída" (`ImersaoConcluida`) consome estes hooks.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useArtifactByType } from "@/hooks/core/useArtifacts";

/** Uma linha da Matriz de Coerência (dono disse × dados mostram). */
export interface CoerenciaRow {
  area: string;
  dono_disse: string;
  dados_mostram: string;
  coerencia: "coerente" | "parcial" | "divergente";
  risco: string;
}

/** Uma linha da Matriz de Validação (dono × líder × dados × realidade). */
export interface ValidacaoRow {
  area: string;
  dono: string;
  lider: string;
  dados: string;
  realidade: string;
  classificacao: "problema_real" | "risco_alto" | "saudavel";
}

/** Wrapper persistido em `artifacts.content` pela edge function. */
export interface ImersaoMatrizContent<T> {
  version: number;
  generated_at: string;
  model: string;
  rows: T[];
}

export function useMatrizCoerencia(cycleId?: string) {
  return useArtifactByType(cycleId, "matriz_coerencia");
}

export function useMatrizValidacao(cycleId?: string) {
  return useArtifactByType(cycleId, "matriz_validacao");
}

/** Dispara `core-analyze-imersao` (staff). Regenera as duas matrizes. */
export function useGenerateImersaoAnalise() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (cycleId: string) => {
      const { data, error } = await supabase.functions.invoke(
        "core-analyze-imersao",
        { body: { cycle_id: cycleId } },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return { cycleId, data };
    },
    onSuccess: ({ cycleId }) => {
      // Invalida todos os artifacts do ciclo (chave em useArtifacts.ts).
      qc.invalidateQueries({ queryKey: ["core", "artifacts", cycleId] });
      toast({
        title: "Análise da Imersão gerada",
        description: "Matrizes de Coerência e Validação atualizadas.",
        variant: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Falha ao gerar a análise da Imersão",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
