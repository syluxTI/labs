import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ACADEMIA_KEY, academiaRpc } from "./academiaDb";

/**
 * Fila de correção manual.
 *
 * O motor já existia: `academia.grade_resposta` dá nota com feedback, promove
 * a tentativa quando não sobra nada pendente e carimba quem corrigiu. O que
 * faltava era alguém enxergar que há trabalho esperando — o hook de correção
 * existia no repo sem uma única tela chamando.
 */

export const CORRECAO_KEY = [ACADEMIA_KEY, "correcao"];

export interface ItemFila {
  tentativa_id: string;
  matricula_id: string;
  aluno_nome: string | null;
  empresa: string | null;
  avaliacao_titulo: string;
  modulo_titulo: string | null;
  submetida_em: string;
  respostas_pendentes: number;
}

export interface RespostaParaCorrigir {
  resposta_id: string;
  questao_id: string;
  enunciado: string;
  input_type: string;
  config: Record<string, unknown> | null;
  points: number;
  value: unknown;
  is_correct: boolean | null;
  points_awarded: number | null;
  feedback: string | null;
}

export function useFilaCorrecao(habilitado: boolean) {
  return useQuery({
    queryKey: [...CORRECAO_KEY, "fila"],
    queryFn: async (): Promise<ItemFila[]> => {
      const { data, error } = await academiaRpc("staff_fila_correcao");
      if (error) throw error;
      return (data ?? []) as ItemFila[];
    },
    enabled: habilitado,
  });
}

export function useRespostasDaTentativa(tentativaId: string | null) {
  return useQuery({
    queryKey: [...CORRECAO_KEY, "respostas", tentativaId],
    queryFn: async (): Promise<RespostaParaCorrigir[]> => {
      const { data, error } = await academiaRpc("staff_respostas_da_tentativa", {
        p_tentativa_id: tentativaId,
      });
      if (error) throw error;
      return (data ?? []) as RespostaParaCorrigir[];
    },
    enabled: !!tentativaId,
  });
}

export function useCorrigirResposta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      respostaId,
      points,
      feedback,
    }: {
      respostaId: string;
      points: number;
      feedback?: string;
    }) => {
      const { error } = await academiaRpc("grade_resposta", {
        p_resposta_id: respostaId,
        p_points: points,
        p_feedback: feedback ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      // Invalida a fila também: corrigir a última resposta pendente tira a
      // tentativa inteira da lista.
      qc.invalidateQueries({ queryKey: CORRECAO_KEY });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "acompanhamento"] });
      toast.success("Correção registrada.");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível corrigir"),
  });
}
