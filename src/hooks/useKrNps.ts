import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export type KrNpsSurveyType =
  | "okr_1" | "okr_2" | "okr_3" | "okr_4" | "okr_5"
  | "reuniao_final";

export interface KrNpsData {
  program_indication: number;
  consultoria: number;
  feedback?: string;
}

export function useKrNps(consultingSessionId: string | undefined) {
  const { user, company } = useAuthContext();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["kr-nps", consultingSessionId, user?.id],
    queryFn: async () => {
      if (!consultingSessionId || !user?.id) return null;
      const { data, error } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .select("*")
        .eq("consulting_session_id", consultingSessionId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!consultingSessionId && !!user?.id,
  });

  const submitMutation = useMutation({
    mutationFn: async ({
      survey,
      surveyType,
      consultantId,
    }: {
      survey: KrNpsData;
      surveyType: KrNpsSurveyType;
      consultantId?: string;
    }) => {
      if (!user?.id || !company?.id || !consultingSessionId) {
        throw new Error("Not authenticated");
      }

      const { data, error } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .insert({
          company_id: company.id,
          user_id: user.id,
          consultant_id: consultantId ?? null,
          consulting_session_id: consultingSessionId,
          survey_type: surveyType,
          program_indication: survey.program_indication,
          consultoria: survey.consultoria,
          feedback: survey.feedback?.trim() || null,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kr-nps", consultingSessionId] });
      // Note: pending-kr-nps is intentionally NOT invalidated here so the
      // "Obrigado pelo feedback" done screen has time to render. The gate
      // refetches on the parent's onComplete callback instead.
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
