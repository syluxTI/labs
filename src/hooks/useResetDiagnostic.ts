import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { captureError } from "@/lib/sentry";

interface ResetDiagnosticParams {
  sessionId: string;
  companyId: string;
  companyName: string;
}

export function useResetDiagnostic() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sessionId }: ResetDiagnosticParams) => {
      // 1. Delete all answers
      const { error: answersError } = await supabase
        .schema('vanguard')
        .from("diagnostic_answers")
        .delete()
        .eq("session_id", sessionId);
      if (answersError) throw answersError;

      // 2. Delete block scores
      const { error: scoresError } = await supabase
        .schema('vanguard')
        .from("diagnostic_block_scores")
        .delete()
        .eq("session_id", sessionId);
      if (scoresError) throw scoresError;

      // 3. Reset session status (use 'in_progress' so auto-complete fires when client re-fills)
      const { error: sessionError } = await supabase
        .schema('vanguard')
        .from("diagnostic_sessions")
        .update({
          status: "in_progress" as any,
          overall_score: null,
          maturity_level: null,
          completed_at: null,
          current_block_id: null,
          current_question_index: 0,
          metadata: {},
        })
        .eq("id", sessionId);
      if (sessionError) throw sessionError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["consultor-completed-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["consultor-session-answers"] });
      queryClient.invalidateQueries({ queryKey: ["carteira-diagnostic-session"] });
      queryClient.invalidateQueries({ queryKey: ["company-details"] });
    },
    onError: (err) => {
      captureError(err, { source: "useResetDiagnostic", operation: "resetDiagnostic" });
    },
  });
}
