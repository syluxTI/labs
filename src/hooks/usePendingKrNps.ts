import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export interface PendingKrNpsSession {
  id: string;
  kr_number: number;
  consultant_id: string | null;
  session_date: string | null;
  nps_unlocked_at: string | null;
}

/**
 * Lists consulting_sessions the consultant has unlocked for NPS that the
 * current user hasn't answered yet. Used by the client-side gate in
 * Planejamento (KR 1-5) and Consultorias (KR 6 / reunião final).
 */
export function usePendingKrNps() {
  const { user, company } = useAuthContext();

  return useQuery({
    queryKey: ["pending-kr-nps", company?.id, user?.id],
    queryFn: async (): Promise<PendingKrNpsSession[]> => {
      if (!company?.id || !user?.id) return [];

      const { data: unlockedSessions, error: sessionsError } = await supabase
        .from("consulting_sessions")
        .select("id, kr_number, consultant_id, session_date, nps_unlocked_at")
        .eq("company_id", company.id)
        .eq("session_type", "followup")
        .eq("nps_unlocked", true as any)
        .not("kr_number", "is", null);
      if (sessionsError) throw sessionsError;
      if (!unlockedSessions || unlockedSessions.length === 0) return [];

      const sessionIds = unlockedSessions.map((s) => s.id);

      const { data: answered, error: answeredError } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .select("consulting_session_id")
        .eq("user_id", user.id)
        .in("consulting_session_id", sessionIds);
      if (answeredError) throw answeredError;

      const answeredIds = new Set(
        (answered || []).map((row: any) => row.consulting_session_id),
      );

      return unlockedSessions
        .filter((s) => !answeredIds.has(s.id) && s.kr_number != null)
        .map((s) => ({
          id: s.id,
          kr_number: s.kr_number as number,
          consultant_id: s.consultant_id,
          session_date: s.session_date,
          nps_unlocked_at: (s as any).nps_unlocked_at ?? null,
        }));
    },
    enabled: !!company?.id && !!user?.id,
  });
}
