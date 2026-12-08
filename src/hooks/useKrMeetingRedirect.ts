import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

/**
 * Single source of truth for "should the client be auto-redirected to schedule the
 * KR meeting?". Returns the target route, or `null` when no redirect should happen.
 *
 * The KR gate (journey_status = meeting_krN_pending_schedule) is reached two ways:
 *  - the client completed the KR and the consultant approved every action
 *    (advance_kr_gate_on_approval trigger), OR
 *  - the deadline cron auto-advanced them even though they DIDN'T finish the KR.
 *
 * We only force-redirect the FIRST case (genuinely completed). Otherwise deadline-
 * advanced / legacy clients get trapped on the booking screen (they can still
 * schedule from the Consultorias tab whenever they want). "Completed" = every action
 * of the KR is approved in vanguard.kr_evidence_review.
 */
export function useKrMeetingRedirect(): string | null {
  const { company } = useAuthContext();
  const status = company?.journey_status as string | undefined;
  const companyId = company?.id;

  const krMatch = status?.match(/^meeting_kr(\d)_pending_schedule$/);
  const krNumber = krMatch ? parseInt(krMatch[1], 10) : null;

  const { data: completed } = useQuery({
    queryKey: ["kr-gate-completed", companyId, krNumber],
    queryFn: async (): Promise<boolean> => {
      // Latest devolutiva session holds the implementation timeline (KR action counts).
      const { data: sess } = await supabase
        .from("consulting_sessions")
        .select("id, implementation_timeline")
        .eq("company_id", companyId!)
        .eq("session_type", "devolutiva")
        .not("implementation_timeline", "is", null)
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      const total =
        (sess?.implementation_timeline as any)?.report?.fases?.[krNumber! - 1]?.execucoes
          ?.length ?? 0;
      if (!sess || total === 0) return false;

      const { count } = await supabase
        .schema("vanguard")
        .from("kr_evidence_review" as any)
        .select("*", { count: "exact", head: true })
        .eq("consulting_session_id", sess.id)
        .eq("kr_number", krNumber!)
        .eq("evidence_status", "approved");

      return (count ?? 0) >= total;
    },
    enabled: !!companyId && !!krNumber,
    staleTime: 30_000,
  });

  // Final meeting: keep existing behavior (distinct, post-KR flow; nobody is stuck there).
  if (status === "final_meeting_pending_schedule") return "/vanguard/agendar-reuniao/6";
  if (krNumber && completed) return `/vanguard/agendar-reuniao/${krNumber}`;
  return null;
}
