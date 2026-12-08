import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export interface NpsSurveyData {
  program_indication: number;
  consultoria: number;
  feedback?: string;
}

export function useNpsSurvey() {
  const { user, company } = useAuthContext();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["nps-survey", company?.id],
    queryFn: async () => {
      if (!company?.id) return null;
      const { data, error } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .select("*")
        .eq("company_id", company.id)
        .eq("survey_type", "consulting")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!company?.id,
  });

  const submitMutation = useMutation({
    mutationFn: async ({
      survey,
      consultantId,
      diagnosticSessionId,
    }: {
      survey: NpsSurveyData;
      consultantId?: string;
      diagnosticSessionId?: string;
    }) => {
      if (!user?.id || !company?.id) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .insert({
          company_id: company.id,
          user_id: user.id,
          consultant_id: consultantId || null,
          diagnostic_session_id: diagnosticSessionId || null,
          program_indication: survey.program_indication,
          consultoria: survey.consultoria,
          feedback: survey.feedback || null,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["nps-survey", company?.id] });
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
