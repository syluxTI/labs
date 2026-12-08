import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ACADEMIA_KEY, academiaRpc } from "./academiaDb";

/**
 * Conclusão do programa e certificado.
 *
 * A regra (RN07): aprovado em todas as provas de módulo publicadas E reunião
 * de conclusão realizada. As duas checagens são do servidor — o certificado é
 * documento, e o botão da tela não pode ser o que decide quem ganha um.
 */

export const CONCLUSAO_KEY = [ACADEMIA_KEY, "conclusao"];

export interface ProgressoConclusao {
  aprovadas: number;
  total: number;
  liberado: boolean;
}

export interface DadosCertificado {
  aluno_nome: string;
  empresa: string | null;
  concluido_em: string;
  modulos_aprovados: number;
  codigo: string;
}

export function useProgressoConclusao() {
  return useQuery({
    queryKey: [...CONCLUSAO_KEY, "progresso"],
    queryFn: async (): Promise<ProgressoConclusao> => {
      const { data, error } = await academiaRpc("progresso_para_conclusao");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return (linha as ProgressoConclusao) ?? { aprovadas: 0, total: 0, liberado: false };
    },
  });
}

/** Devolve null enquanto o aluno não concluiu — o gate é da RPC. */
export function useMeuCertificado() {
  return useQuery({
    queryKey: [...CONCLUSAO_KEY, "certificado"],
    queryFn: async (): Promise<DadosCertificado | null> => {
      const { data, error } = await academiaRpc("meu_certificado");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return (linha as DadosCertificado) ?? null;
    },
  });
}

/** Ação do professor depois da reunião de conclusão. */
export function useRegistrarConclusao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (meetingId: string) => {
      const { error } = await academiaRpc("registrar_conclusao", { p_meeting_id: meetingId });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY] });
      toast.success("Programa concluído. O certificado já está disponível para o aluno.");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível concluir"),
  });
}
