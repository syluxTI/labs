import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

interface ToggleArgs {
  companyId: string;
  kr_number: number;
  /** Existing consulting_sessions.id, when one exists for this KR. */
  sessionId?: string | null;
  unlock: boolean;
}

/**
 * Cascade-lookup for a consultant_id when we have to create a placeholder
 * session: prefer an existing session on the company, fall back to the
 * company's primary consultant in company_team_members, then to the caller.
 * The chosen id must be a profile with role='consultant', otherwise the
 * client side won't be able to read it via can_view_profile().
 */
async function resolveConsultantId(companyId: string, fallback: string): Promise<string> {
  const { data: sess } = await supabase
    .from("consulting_sessions")
    .select("consultant_id")
    .eq("company_id", companyId)
    .not("consultant_id", "is", null)
    .limit(1)
    .maybeSingle();
  if (sess?.consultant_id) return sess.consultant_id as string;

  const { data: team } = await supabase
    .from("company_team_members" as any)
    .select("user_id")
    .eq("company_id", companyId)
    .eq("role", "consultant")
    .limit(1)
    .maybeSingle();
  const teamUserId = (team as any)?.user_id as string | undefined;
  if (teamUserId) return teamUserId;

  return fallback;
}

/**
 * Consultor/admin mutation: toggles nps_unlocked on a consulting_session,
 * letting staff release or block the KR / reunião final NPS gate at any time
 * (independent of meeting date/status). When no consulting_sessions row
 * exists for the KR yet, an unlock creates a placeholder row (status=completed,
 * placeholder times) so the client survey has something to attach to.
 */
export function useToggleKrNps(companyId?: string) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ companyId: cid, kr_number, sessionId, unlock }: ToggleArgs) => {
      if (!user?.id) throw new Error("Not authenticated");

      if (sessionId) {
        const patch = unlock
          ? {
              nps_unlocked: true,
              nps_unlocked_at: new Date().toISOString(),
              nps_unlocked_by: user.id,
            }
          : {
              nps_unlocked: false,
              nps_unlocked_at: null,
              nps_unlocked_by: null,
            };
        const { data, error } = await supabase
          .from("consulting_sessions")
          .update(patch as any)
          .eq("id", sessionId)
          .select("id")
          .maybeSingle();
        if (error) throw error;
        return data;
      }

      // No row yet. Locking is a no-op — there's nothing to lock.
      if (!unlock) return null;

      const consultantId = await resolveConsultantId(cid, user.id);
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("consulting_sessions")
        .insert({
          company_id: cid,
          consultant_id: consultantId,
          scheduled_by: user.id,
          session_date: today,
          start_time: "00:00:00",
          end_time: "00:00:00",
          session_type: "followup",
          status: "completed",
          kr_number,
          nps_unlocked: true,
          nps_unlocked_at: new Date().toISOString(),
          nps_unlocked_by: user.id,
        } as any)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["consulting-sessions-with-nps"] });
      if (companyId) {
        queryClient.invalidateQueries({ queryKey: ["pending-kr-nps", companyId] });
      }
    },
  });
}
