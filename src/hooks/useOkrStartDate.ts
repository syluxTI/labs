import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Fetches the date when a specific OKR phase started for a company,
 * by querying the journey_status_change event in company_timeline_events.
 */
export function useOkrStartDate(companyId: string | undefined, krNumber: number) {
  return useQuery({
    queryKey: ["okr-start-date", companyId, krNumber],
    queryFn: async (): Promise<Date | null> => {
      if (!companyId) return null;

      const targetStatus = `action_plan_kr${krNumber}_doing`;

      const { data, error } = await supabase
        .from("company_timeline_events")
        .select("created_at, metadata")
        .eq("company_id", companyId)
        .eq("event_type", "journey_status_change")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const event = (data || []).find(
        (e) => (e.metadata as any)?.new_status === targetStatus
      );

      return event ? new Date(event.created_at) : null;
    },
    enabled: !!companyId && krNumber >= 1 && krNumber <= 5,
  });
}
