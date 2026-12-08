import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import { computeNps } from "@/lib/nps";

export type NpsResponse =
  CoreDatabase["core"]["Tables"]["nps_responses"]["Row"];

const npsKey = (cycleId: string) => ["core", "nps", cycleId] as const;

export function useNps(cycleId: string | undefined) {
  return useQuery({
    queryKey: cycleId ? npsKey(cycleId) : ["core", "nps", "none"],
    queryFn: async () => {
      if (!cycleId) return [];
      const { data, error } = await coreClient
        .from("nps_responses")
        .select("*")
        .eq("cycle_id", cycleId);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!cycleId,
  });
}

export function useSubmitNps() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: {
      cycle_id: string;
      score: number;
      comment?: string;
    }) => {
      if (!user) throw new Error("Não autenticado.");
      const { data, error } = await coreClient
        .from("nps_responses")
        .insert({
          cycle_id: payload.cycle_id,
          respondent_user_id: user.id,
          score: payload.score,
          comment: payload.comment,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: npsKey(data.cycle_id) });
      toast({ title: "NPS registrado. Obrigado!" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao registrar NPS",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** NPS das respostas do ciclo — fórmula única em src/lib/nps.ts (BRL-279). */
export function computeNpsScore(responses: NpsResponse[]): number | null {
  return computeNps(responses.map((r) => r.score));
}
