import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export interface MonitoriaNpsData {
  program_indication: number;
  feedback?: string;
  feedback_extra?: string;
}

export function useMonitoriaNps(monitoriaId: string | undefined) {
  const { user, company } = useAuthContext();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["monitoria-nps", monitoriaId, user?.id],
    queryFn: async () => {
      if (!monitoriaId || !user?.id) return null;
      const { data, error } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .select("*")
        .eq("monitoria_id", monitoriaId)
        .eq("user_id", user.id)
        .eq("survey_type", "monitoria")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!monitoriaId && !!user?.id,
  });

  const submitMutation = useMutation({
    mutationFn: async (survey: MonitoriaNpsData) => {
      if (!user?.id || !company?.id || !monitoriaId) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .insert({
          company_id: company.id,
          user_id: user.id,
          monitoria_id: monitoriaId,
          survey_type: "monitoria",
          program_indication: survey.program_indication,
          consultoria: null,
          feedback: survey.feedback || null,
          feedback_extra: survey.feedback_extra || null,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monitoria-nps", monitoriaId] });
    },
  });

  return {
    survey: query.data,
    hasCompleted: !!query.data,
    isLoading: query.isLoading,
    submit: submitMutation.mutateAsync,
    isSubmitting: submitMutation.isPending,
  };
}
