import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useUserCompany } from "./useCompany";
import { computeOverallProgress, isKpiCompleted } from "./usePlanejamento";
import { adaptBrandAuditPhases } from "@/types/marketing-planning";
import type { FaseImplementacao, KpiEvidence, PlanningProgress } from "@/types/implementation-timeline";
import type { BrandAuditAiInsights, AiStatus } from "@/types/brand-audit";

interface MarketingPlanningSession {
  id: string;
  ai_insights: BrandAuditAiInsights | null;
  ai_status: AiStatus;
  marketing_planning_progress: PlanningProgress | null;
}

export function usePlanejamentoMarketing() {
  const queryClient = useQueryClient();
  const { company, isLoading: companyLoading } = useUserCompany();

  const sessionQuery = useQuery({
    queryKey: ["marketing-planning-session", company?.id],
    queryFn: async (): Promise<MarketingPlanningSession | null> => {
      const { data, error } = await supabase
        .schema('vanguard')
        .from("brand_audit_sessions")
        .select("id, ai_insights, ai_status, marketing_planning_progress")
        .eq("company_id", company!.id)
        .eq("ai_status", "completed")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as MarketingPlanningSession | null;
    },
    enabled: !!company?.id,
  });

  const session = sessionQuery.data;
  const aiReport = session?.ai_insights?.report ?? null;
  const phases = aiReport?.implementation_timeline?.phases ?? [];
  const fases: FaseImplementacao[] = phases.length > 0 ? adaptBrandAuditPhases(phases) : [];
  const progress: PlanningProgress = session?.marketing_planning_progress || {};

  const submitEvidence = useMutation({
    mutationFn: async ({
      faseIndex,
      actionIndex,
      evidence,
    }: {
      faseIndex: number;
      actionIndex: number;
      evidence: KpiEvidence | false;
    }) => {
      if (!session?.id) throw new Error("No session");
      const key = String(faseIndex);
      const fase = fases[faseIndex];
      if (!fase) throw new Error("Invalid phase");

      const current = progress[key] || new Array(fase.execucoes.length).fill(false);
      const updated = [...current];
      updated[actionIndex] = evidence === false ? false : evidence;

      const newProgress = { ...progress, [key]: updated };

      const { error } = await supabase
        .schema('vanguard')
        .from("brand_audit_sessions")
        .update({ marketing_planning_progress: newProgress } as any)
        .eq("id", session.id);
      if (error) throw error;

      return newProgress;
    },
    onMutate: async ({ faseIndex, actionIndex, evidence }) => {
      const queryKey = ["marketing-planning-session", company?.id];
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<MarketingPlanningSession | null>(queryKey);
      if (prev) {
        const key = String(faseIndex);
        const fase = fases[faseIndex];
        const current = (prev.marketing_planning_progress || {})[key] || new Array(fase?.execucoes.length || 0).fill(false);
        const updated = [...current];
        updated[actionIndex] = evidence === false ? false : evidence;
        queryClient.setQueryData(queryKey, {
          ...prev,
          marketing_planning_progress: { ...(prev.marketing_planning_progress || {}), [key]: updated },
        });
      }
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev !== undefined) {
        queryClient.setQueryData(["marketing-planning-session", company?.id], context.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["marketing-planning-session", company?.id] });
    },
  });

  return {
    timeline: aiReport?.implementation_timeline ?? null,
    session,
    fases,
    progress,
    overallProgress: computeOverallProgress(fases, progress),
    isLoading: companyLoading || sessionQuery.isLoading,
    hasTimeline: fases.length > 0,
    submitEvidence: submitEvidence.mutate,
    companyId: company?.id,
  };
}
