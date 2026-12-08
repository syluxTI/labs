import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type HealthScoreSourceTable =
  | "planning_action"
  | "trilha_completion"
  | "trilha_video_progress"
  | "trilha_atividade"
  | "cs_adjustment"
  | "decay";

export interface HealthScoreEvent {
  id: string;
  company_id: string;
  delta: number;
  reason: string;
  source_table: HealthScoreSourceTable;
  source_id: string | null;
  source_event: string;
  created_by: string | null;
  created_at: string;
  reversed_at: string | null;
  reversed_by: string | null;
  reversed_reason: string | null;
  created_by_profile?: {
    full_name: string | null;
    email: string;
  } | null;
  reversed_by_profile?: {
    full_name: string | null;
    email: string;
  } | null;
}

const QUERY_KEY = (companyId: string | undefined) =>
  ["health-score-events", companyId] as const;

export function useHealthScoreEvents(companyId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEY(companyId),
    queryFn: async (): Promise<HealthScoreEvent[]> => {
      if (!companyId) return [];

      const { data, error } = await (supabase as any)
        .schema('vanguard')
        .from("health_score_events")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });

      if (error) throw error;

      const events = (data ?? []) as HealthScoreEvent[];

      const userIds = new Set<string>();
      events.forEach((e) => {
        if (e.created_by) userIds.add(e.created_by);
        if (e.reversed_by) userIds.add(e.reversed_by);
      });

      if (userIds.size === 0) return events;

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", Array.from(userIds));

      const profileById = new Map(
        (profiles ?? []).map((p) => [p.id, { full_name: p.full_name, email: p.email }]),
      );

      return events.map((e) => ({
        ...e,
        created_by_profile: e.created_by ? profileById.get(e.created_by) ?? null : null,
        reversed_by_profile: e.reversed_by ? profileById.get(e.reversed_by) ?? null : null,
      }));
    },
    enabled: !!companyId,
  });
}

export function useAdjustHealthScore(companyId: string | undefined) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ delta, reason }: { delta: number; reason: string }) => {
      if (!companyId) throw new Error("companyId required");

      const { data, error } = await (supabase as any).rpc("cs_adjust_health_score", {
        p_company_id: companyId,
        p_delta: delta,
        p_reason: reason,
      });

      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY(companyId) });
      qc.invalidateQueries({ queryKey: ["company-details", companyId] });
      qc.invalidateQueries({ queryKey: ["consultor-companies"] });
    },
  });
}

export function useReverseHealthEvent(companyId: string | undefined) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ eventId, reason }: { eventId: string; reason: string }) => {
      const { error } = await (supabase as any).rpc("cs_reverse_health_event", {
        p_event_id: eventId,
        p_reason: reason,
      });

      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY(companyId) });
      qc.invalidateQueries({ queryKey: ["company-details", companyId] });
      qc.invalidateQueries({ queryKey: ["consultor-companies"] });
    },
  });
}
