import { repetirConsulta } from "@/lib/talentos/consulta";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { talentosClient } from "@/integrations/supabase/talentos-client";
import { toast } from "sonner";
import type {
  TalentosScorecard,
  TalentosScorecardCalculado,
  TalentosScorecardSugerido,
} from "@/integrations/supabase/talentos-types";

export const CHAVE_SCORECARDS = ["talentos", "scorecards"] as const;

export function primeiroDiaDoMes(data = new Date()): string {
  return new Date(data.getFullYear(), data.getMonth(), 1).toISOString().slice(0, 10);
}

export function mesesRecentes(quantidade = 12): string[] {
  const hoje = new Date();
  return Array.from({ length: quantidade }, (_, i) =>
    new Date(hoje.getFullYear(), hoje.getMonth() - i, 1).toISOString().slice(0, 10),
  );
}

export function useScorecards(mes: string) {
  return useQuery({
    queryKey: [...CHAVE_SCORECARDS, mes],
    queryFn: async (): Promise<TalentosScorecardCalculado[]> => {
      const { data, error } = await talentosClient
        .from("vw_scorecards")
        .select("*")
        .eq("mes", mes)
        .order("consultora_nome");
      if (error) throw error;
      return data ?? [];
    },
    retry: repetirConsulta,
    staleTime: 60 * 1000,
  });
}

export function useHistoricoDoScorecard(consultoraId: string | undefined, meses = 6) {
  return useQuery({
    queryKey: [...CHAVE_SCORECARDS, "historico", consultoraId, meses],
    enabled: Boolean(consultoraId),
    retry: repetirConsulta,
    queryFn: async (): Promise<TalentosScorecardCalculado[]> => {
      const limite = mesesRecentes(meses).at(-1) as string;
      const { data, error } = await talentosClient
        .from("vw_scorecards")
        .select("*")
        .eq("consultora_id", consultoraId as string)
        .gte("mes", limite)
        .order("mes");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useScorecardSugerido(mes: string, habilitado = false) {
  return useQuery({
    queryKey: [...CHAVE_SCORECARDS, "sugerido", mes],
    enabled: habilitado,
    retry: repetirConsulta,
    queryFn: async (): Promise<TalentosScorecardSugerido[]> => {
      const { data, error } = await talentosClient.rpc("scorecard_sugerido", { _mes: mes });
      if (error) throw error;
      return (data as TalentosScorecardSugerido[]) ?? [];
    },
  });
}

export function useSalvarScorecard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      scorecard: Partial<TalentosScorecard> & { consultora_id: string; mes: string },
    ) => {
      const { data, error } = await talentosClient
        .from("scorecards")
        .upsert(scorecard as TalentosScorecard, { onConflict: "consultora_id,mes" })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE_SCORECARDS });
      toast.success("Scorecard salvo");
    },
    onError: (erro: Error) => toast.error(erro.message),
  });
}

export function mediaMovel(
  historico: TalentosScorecardCalculado[],
  janela = 3,
): number | null {
  const notas = historico
    .slice(-janela)
    .map((s) => s.nota_final)
    .filter((n): n is number => typeof n === "number");
  if (notas.length === 0) return null;
  return notas.reduce((a, b) => a + b, 0) / notas.length;
}
