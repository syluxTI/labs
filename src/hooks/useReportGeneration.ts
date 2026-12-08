import { useRef, useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ExecutiveReport } from "@/types/executive-report";
import type { ImplementationTimeline, PlanningProgress } from "@/types/implementation-timeline";

const MAX_POLL_DURATION_MS = 300_000; // 5 minutes

// ── Generate Executive Report ─────────────────────────────────

export function useGenerateExecutiveReport() {
  return useMutation({
    mutationFn: async (consultingSessionId: string): Promise<{ success: boolean }> => {
      const { data, error } = await supabase.functions.invoke("generate-executive-report", {
        body: { consulting_session_id: consultingSessionId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
  });
}

// ── Generate Implementation Timeline ──────────────────────────

export function useGenerateImplementationTimeline() {
  return useMutation({
    mutationFn: async (consultingSessionId: string): Promise<{ success: boolean }> => {
      const { data, error } = await supabase.functions.invoke("generate-implementation-timeline", {
        body: { consulting_session_id: consultingSessionId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
  });
}

// ── Generate Devolutiva (Insight 360°) ─────────────────────────────

export function useGenerateDevolutiva() {
  return useMutation({
    mutationFn: async ({ companyId, consultingSessionId }: { companyId: string; consultingSessionId: string }): Promise<{ success: boolean }> => {
      const { data, error } = await supabase.functions.invoke("generate-ai-report", {
        body: { company_id: companyId, consulting_session_id: consultingSessionId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
  });
}

// ── Poll Report Statuses ─────────────────────────────────────

interface ReportStatusRow {
  ai_insights: unknown | null;
  ai_report_status: string | null;
  executive_report: ExecutiveReport | null;
  executive_report_status: string | null;
  implementation_timeline: ImplementationTimeline | null;
  implementation_timeline_status: string | null;
  reports_published_at: string | null;
  planning_progress: PlanningProgress | null;
}

export function useReportStatuses(sessionId: string | null) {
  const pollStartRef = useRef<number | null>(null);

  useEffect(() => {
    pollStartRef.current = sessionId ? Date.now() : null;
  }, [sessionId]);

  return useQuery({
    queryKey: ["report-statuses", sessionId],
    queryFn: async (): Promise<ReportStatusRow> => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("ai_insights, ai_report_status, executive_report, executive_report_status, implementation_timeline, implementation_timeline_status, reports_published_at, planning_progress")
        .eq("id", sessionId!)
        .single();

      if (error) throw error;

      const row = data as unknown as ReportStatusRow;

      // Auto-fix stuck "generating" when report data already exists
      if (row.ai_insights && row.ai_report_status === "generating") {
        row.ai_report_status = "draft";
      }
      if (row.executive_report && row.executive_report_status === "generating") {
        row.executive_report_status = "draft";
      }
      if (row.implementation_timeline && row.implementation_timeline_status === "generating") {
        row.implementation_timeline_status = "draft";
      }

      // Auto-fail if polling exceeds max duration
      if (pollStartRef.current && Date.now() - pollStartRef.current > MAX_POLL_DURATION_MS) {
        if (row.ai_report_status === "generating") {
          row.ai_report_status = "failed";
        }
        if (row.executive_report_status === "generating") {
          row.executive_report_status = "failed";
        }
        if (row.implementation_timeline_status === "generating") {
          row.implementation_timeline_status = "failed";
        }
      }

      return row;
    },
    enabled: !!sessionId,
    refetchInterval: (query) => {
      const row = query.state.data as ReportStatusRow | undefined;
      if (!row) return false;
      const isGenerating =
        row.ai_report_status === "generating" ||
        row.executive_report_status === "generating" ||
        row.implementation_timeline_status === "generating";
      return isGenerating ? 3000 : false;
    },
  });
}
