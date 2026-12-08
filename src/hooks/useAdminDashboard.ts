import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { computeNps } from "@/lib/nps";

export function useAdminKpis() {
  return useQuery({
    queryKey: ["admin-dashboard-kpis"],
    queryFn: async () => {
      const [companies, users, sessions, questions, nps, reports] =
        await Promise.all([
          supabase
            .from("companies")
            .select("id, is_active, current_monthly_revenue, average_ticket"),
          supabase
            .from("profiles")
            .select("*", { count: "exact", head: true }),
          supabase
            .schema('vanguard')
            .from("diagnostic_sessions")
            .select("status"),
          supabase
            .schema('vanguard')
            .from("diagnostic_questions")
            .select("*", { count: "exact", head: true })
            .eq("is_active", true),
          supabase
            .schema('vanguard')
            .from("nps_surveys" as any)
            .select("program_indication"),
          supabase
            .from("consulting_sessions")
            .select("reports_published_at, ai_report_status, executive_report_status, implementation_timeline_status"),
        ]);

      const companyData = companies.data || [];
      const activeCompanies = companyData.filter((c) => c.is_active !== false).length;
      const mrr = companyData.reduce(
        (sum, c) => sum + (c.current_monthly_revenue || 0),
        0
      );
      const withTicket = companyData.filter((c) => c.average_ticket && c.average_ticket > 0);
      const avgTicket =
        withTicket.length > 0
          ? withTicket.reduce((sum, c) => sum + c.average_ticket!, 0) / withTicket.length
          : 0;

      const sessionData = sessions.data || [];
      const completedDiagnostics = sessionData.filter(
        (s) => s.status === "completed"
      ).length;
      const inProgressDiagnostics = sessionData.filter(
        (s) => s.status === "in_progress"
      ).length;

      const npsData = (nps.data || []) as { program_indication: number }[];
      const npsScore = computeNps(npsData.map((s) => s.program_indication));

      const reportData = reports.data || [];
      const publishedReports = reportData.filter(
        (r) => r.reports_published_at
      ).length;
      const pendingReports = reportData.filter(
        (r) =>
          !r.reports_published_at &&
          (r.ai_report_status || r.executive_report_status || r.implementation_timeline_status)
      ).length;

      return {
        totalCompanies: companyData.length,
        activeCompanies,
        mrr,
        avgTicket,
        totalUsers: users.count || 0,
        totalDiagnostics: sessionData.length,
        completedDiagnostics,
        inProgressDiagnostics,
        activeQuestions: questions.count || 0,
        npsScore,
        npsTotal: npsData.length,
        publishedReports,
        pendingReports,
      };
    },
  });
}

export function useAdminPipelineData() {
  return useQuery({
    queryKey: ["admin-dashboard-pipeline"],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("journey_status");
      return data || [];
    },
  });
}

export function useAdminConsultantWorkload() {
  return useQuery({
    queryKey: ["admin-dashboard-consultant-workload"],
    queryFn: async () => {
      const { data } = await supabase
        .from("consulting_sessions")
        .select("consultant_id, company_id, consultant:profiles!consulting_sessions_consultant_id_fkey(full_name)");
      return (data || []) as Array<{
        consultant_id: string;
        company_id: string;
        consultant: { full_name: string } | null;
      }>;
    },
  });
}

export function useAdminMaturityByPillar() {
  return useQuery({
    queryKey: ["admin-dashboard-maturity-pillar"],
    queryFn: async () => {
      const { data } = await supabase.rpc("get_maturity_by_pillar");
      return (data || []) as Array<{
        block_slug: string;
        block_name: string;
        avg_score: number;
      }>;
    },
  });
}

export function useAdminReportDelivery() {
  return useQuery({
    queryKey: ["admin-dashboard-report-delivery"],
    queryFn: async () => {
      const { data } = await supabase
        .from("consulting_sessions")
        .select(
          "id, ai_report_status, executive_report_status, implementation_timeline_status, reports_published_at, company:companies(name)"
        )
        .not("ai_report_status", "is", null);
      return (data || []) as Array<{
        id: string;
        ai_report_status: string | null;
        executive_report_status: string | null;
        implementation_timeline_status: string | null;
        reports_published_at: string | null;
        company: { name: string } | null;
      }>;
    },
  });
}

export function useAdminPendingAlerts() {
  return useQuery({
    queryKey: ["admin-dashboard-pending-alerts"],
    queryFn: async () => {
      const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();
      const today = new Date().toISOString().slice(0, 10);

      const [pendingReg, stuckDiag, allCompanyIds, assignedCompanyIds, overdueTasks] =
        await Promise.all([
          supabase
            .from("companies")
            .select("id, name")
            .eq("journey_status", "client_pending_approval")
            .limit(5),
          // companies vive em outro schema — PostgREST não faz embed
          // cross-schema; o nome é resolvido abaixo via allCompanyIds.
          supabase
            .schema('vanguard')
            .from("diagnostic_sessions")
            .select("id, created_at, company_id")
            .eq("status", "in_progress")
            .lt("created_at", sevenDaysAgo)
            .limit(5),
          supabase.from("companies").select("id, name"),
          supabase
            .from("company_team_members")
            .select("company_id")
            .eq("role", "consultant"),
          supabase
            .from("company_tasks")
            .select("id, title, due_date, company:companies(name)")
            .neq("status", "completed")
            .lt("due_date", today)
            .order("due_date", { ascending: true })
            .limit(5),
        ]);

      const assignedIds = new Set(
        (assignedCompanyIds.data || []).map((r) => r.company_id)
      );
      const unassigned = (allCompanyIds.data || [])
        .filter((c) => !assignedIds.has(c.id))
        .slice(0, 5);

      const companyNameById = new Map(
        (allCompanyIds.data || []).map((c) => [c.id, c.name])
      );
      const stuckDiagnostics = (
        (stuckDiag.data || []) as Array<{
          id: string;
          created_at: string;
          company_id: string | null;
        }>
      ).map((d) => {
        const name = d.company_id ? companyNameById.get(d.company_id) : null;
        return {
          id: d.id,
          created_at: d.created_at,
          company: name ? { name } : null,
        };
      });

      return {
        pendingRegistrations: pendingReg.data || [],
        stuckDiagnostics,
        unassignedCompanies: unassigned,
        overdueTasks: (overdueTasks.data || []) as Array<{
          id: string;
          title: string;
          due_date: string;
          company: { name: string } | null;
        }>,
      };
    },
  });
}

export function useAdminUpcomingSessions() {
  return useQuery({
    queryKey: ["admin-dashboard-upcoming-sessions"],
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await supabase
        .from("consulting_sessions")
        .select(
          "id, session_date, start_time, end_time, session_type, kr_number, company:companies(name), consultant:profiles!consulting_sessions_consultant_id_fkey(full_name)"
        )
        .gte("session_date", today)
        .order("session_date", { ascending: true })
        .order("start_time", { ascending: true })
        .limit(5);
      return (data || []) as Array<{
        id: string;
        session_date: string;
        start_time: string;
        end_time: string;
        session_type: string | null;
        kr_number: number | null;
        company: { name: string } | null;
        consultant: { full_name: string } | null;
      }>;
    },
  });
}

// ─── Dashboard Consultorias hooks ───────────────────────────────────

export function useConsultantSessions() {
  return useQuery({
    queryKey: ["admin-dashboard-consultant-sessions"],
    queryFn: async () => {
      const { data } = await supabase
        .from("consulting_sessions")
        .select("consultant_id, status, consultant:profiles!consulting_sessions_consultant_id_fkey(full_name)");
      return (data || []) as Array<{
        consultant_id: string;
        status: string | null;
        consultant: { full_name: string } | null;
      }>;
    },
  });
}

export function useConsultantNps(enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["admin-dashboard-consultant-nps"],
    queryFn: async () => {
      const { data } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .select("program_indication, consultant_id");
      return (data || []) as Array<{
        program_indication: number;
        consultant_id: string | null;
      }>;
    },
  });
}

export function useKrProgress() {
  return useQuery({
    queryKey: ["admin-dashboard-kr-progress"],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("journey_status, name");
      return (data || []) as Array<{ journey_status: string; name: string }>;
    },
  });
}

export function useConsultingHours() {
  return useQuery({
    queryKey: ["admin-dashboard-consulting-hours"],
    queryFn: async () => {
      const { data } = await supabase
        .from("consulting_sessions")
        .select("consultant_id, start_time, end_time, status, consultant:profiles!consulting_sessions_consultant_id_fkey(full_name)")
        .eq("status", "completed");
      return (data || []) as Array<{
        consultant_id: string;
        start_time: string;
        end_time: string;
        status: string;
        consultant: { full_name: string } | null;
      }>;
    },
  });
}

export function useBottlenecks() {
  return useQuery({
    queryKey: ["admin-dashboard-bottlenecks"],
    queryFn: async () => {
      const fiveDaysAgo = new Date(Date.now() - 5 * 86400000).toISOString();

      const [stuckCompanies, pillarScores] = await Promise.all([
        supabase
          .from("companies")
          .select("id, name, journey_status, updated_at")
          .lt("updated_at", fiveDaysAgo)
          .not("journey_status", "in", '("cycle_completed","client_pending_approval","client_reproved_cs","devolutiva_scheduled")'),
        supabase
          .schema('vanguard')
          .from("diagnostic_answers")
          .select("raw_score, question:diagnostic_questions!inner(block:diagnostic_blocks!inner(name, slug))")
          .not("raw_score", "is", null),
      ]);

      return {
        stuckCompanies: (stuckCompanies.data || []) as Array<{
          id: string;
          name: string;
          journey_status: string;
          updated_at: string;
        }>,
        pillarScores: (pillarScores.data || []) as Array<{
          raw_score: number;
          question: { block: { name: string; slug: string } };
        }>,
      };
    },
  });
}

export function useAdminActivityTimeline() {
  return useQuery({
    queryKey: ["admin-dashboard-activity-timeline"],
    queryFn: async () => {
      const { data } = await supabase
        .from("company_timeline_events")
        .select("id, event_type, title, description, metadata, created_at, company:companies(name)")
        .order("created_at", { ascending: false })
        .limit(10);
      return (data || []) as Array<{
        id: string;
        event_type: string;
        title: string;
        description: string | null;
        metadata: Record<string, unknown> | null;
        created_at: string;
        company: { name: string } | null;
      }>;
    },
  });
}
