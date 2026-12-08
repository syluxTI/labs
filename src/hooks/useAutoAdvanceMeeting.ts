import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

const MEETING_TO_NEXT: Record<number, string> = {
  1: "action_plan_kr2_doing",
  2: "action_plan_kr3_doing",
  3: "action_plan_kr4_doing",
  4: "action_plan_kr5_doing",
  5: "final_meeting_pending_schedule",
  6: "cycle_completed", // final meeting → cycle done
};

/**
 * Auto-advances journey_status when a KR or final meeting's scheduled time has passed.
 * Runs once per page load when status matches meeting_krN_scheduled or final_meeting_scheduled.
 */
export function useAutoAdvanceMeeting() {
  const { company } = useAuthContext();
  const queryClient = useQueryClient();
  const ran = useRef(false);

  useEffect(() => {
    const status = company?.journey_status as string | undefined;
    if (!status || !company?.id || ran.current) return;

    // Match KR meetings (meeting_kr1_scheduled..meeting_kr5_scheduled) or final meeting
    let krNum: number | null = null;
    const krMatch = status.match(/^meeting_kr(\d)_scheduled$/);
    if (krMatch) {
      krNum = parseInt(krMatch[1], 10);
    } else if (status === "final_meeting_scheduled") {
      krNum = 6;
    }

    if (krNum === null) return;

    const nextStatus = MEETING_TO_NEXT[krNum];
    if (!nextStatus) return;

    ran.current = true;

    (async () => {
      // Find the followup session for this KR (or final meeting with kr_number=6)
      const { data: session } = await supabase
        .from("consulting_sessions")
        .select("id, session_date, end_time, status")
        .eq("company_id", company.id)
        .eq("session_type", "followup")
        .eq("kr_number", krNum!)
        .in("status", ["scheduled", "confirmed"])
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!session) return;

      // Check if meeting time has passed
      const meetingEnd = new Date(`${session.session_date}T${session.end_time}`);
      if (new Date() <= meetingEnd) return;

      // Auto-complete the session
      await supabase
        .from("consulting_sessions")
        .update({ status: "completed" })
        .eq("id", session.id);

      // Advance journey status
      await supabase
        .from("companies")
        .update({ journey_status: nextStatus })
        .eq("id", company.id);

      // Invalidate queries so UI updates
      queryClient.invalidateQueries({ queryKey: ["planejamento-session", company.id] });
      queryClient.invalidateQueries({ queryKey: ["company-details", company.id] });
    })();
  }, [company?.journey_status, company?.id, queryClient]);
}
