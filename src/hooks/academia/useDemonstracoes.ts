import { useQuery } from "@tanstack/react-query";
import { academiaRpc, ACADEMIA_KEY } from "./academiaDb";
import { sanitizeState, type EstadoDoQuestionario } from "@/lib/academia/demonstracoes/engine";

export const DEMONSTRACOES_KEY = [ACADEMIA_KEY, "demonstracoes"] as const;

export function useDemonstracoes() {
  return useQuery({
    queryKey: DEMONSTRACOES_KEY,
    staleTime: Infinity,
    retry: 1,
    queryFn: async (): Promise<EstadoDoQuestionario> => {
      const { data, error } = await academiaRpc("ler_demonstracoes");
      if (error) throw new Error(error.message);
      return sanitizeState(data);
    },
  });
}

export async function gravarDemonstracoes(estado: EstadoDoQuestionario) {
  const { error } = await academiaRpc("salvar_demonstracoes", { p: estado });
  if (error) throw new Error(error.message);
}
