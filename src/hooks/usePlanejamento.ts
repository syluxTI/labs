import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useUserCompany } from "./useCompany";
import type { ImplementationTimeline, FaseImplementacao, KpiEvidence, EvidenceFileRef, PlanningTools } from "@/types/implementation-timeline";

export type PlanningProgress = Record<string, (boolean | KpiEvidence)[]>;

/** Check if a KPI entry is completed (handles both old boolean and new evidence format) */
export function isKpiCompleted(entry: boolean | KpiEvidence | undefined): boolean {
  if (!entry) return false;
  if (typeof entry === "boolean") return entry;
  return entry.completed;
}

/** Get evidence data from a KPI entry (returns null for old boolean entries) */
export function getKpiEvidence(entry: boolean | KpiEvidence | undefined): KpiEvidence | null {
  if (!entry || typeof entry === "boolean") return null;
  return entry;
}

/**
 * Normaliza os anexos de uma evidência para uma lista, retrocompatível (BRL-152):
 * usa `files[]` quando presente; senão cai para o par singular `file_url`/`file_name`.
 */
export function getEvidenceFiles(evidence: KpiEvidence | null | undefined): EvidenceFileRef[] {
  if (!evidence) return [];
  if (evidence.files && evidence.files.length > 0) return evidence.files;
  if (evidence.file_url) return [{ url: evidence.file_url, name: evidence.file_name || "arquivo" }];
  return [];
}

interface PlanejamentoSession {
  id: string;
  implementation_timeline: ImplementationTimeline | null;
  implementation_timeline_status: string | null;
  planning_progress: PlanningProgress | null;
  implementation_timeline_tools: PlanningTools | null;
}

function parseMonths(periodo: string): { start: number; end: number } {
  const nums = periodo.match(/\d+/g);
  if (!nums || nums.length === 0) return { start: 1, end: 2 };
  if (nums.length === 1) return { start: parseInt(nums[0]), end: parseInt(nums[0]) };
  return { start: parseInt(nums[0]), end: parseInt(nums[1]) };
}

export function computeOverallProgress(
  fases: FaseImplementacao[],
  progress: PlanningProgress,
): number {
  let total = 0;
  let done = 0;
  fases.forEach((fase, i) => {
    const arr = progress[String(i)] || [];
    total += fase.execucoes.length;
    done += arr.slice(0, fase.execucoes.length).filter((entry) => isKpiCompleted(entry)).length;
  });
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

export function usePlanejamento() {
  const queryClient = useQueryClient();
  const { company, isLoading: companyLoading } = useUserCompany();

  const sessionQuery = useQuery({
    queryKey: ["planejamento-session", company?.id],
    queryFn: async (): Promise<PlanejamentoSession | null> => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("id, implementation_timeline, implementation_timeline_status, planning_progress, implementation_timeline_tools")
        .eq("company_id", company!.id)
        .eq("session_type", "devolutiva")
        .not("implementation_timeline", "is", null)
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as PlanejamentoSession | null;
    },
    enabled: !!company?.id,
  });

  const session = sessionQuery.data;
  const timeline = session?.implementation_timeline ?? null;
  const fases = timeline?.report?.fases ?? [];
  const progress: PlanningProgress = session?.planning_progress || {};
  const tools: PlanningTools = session?.implementation_timeline_tools || {};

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
        .from("consulting_sessions")
        .update({ planning_progress: newProgress } as any)
        .eq("id", session.id);
      if (error) throw error;

      // Mirror the submission into the relational review layer so the consultant can
      // validate it. Completing a phase no longer advances the journey on its own —
      // the gate (action_plan_krN_doing → meeting_krN_pending_schedule) is opened by the
      // advance_kr_gate_on_approval trigger once every action of the KR is approved.
      if (company?.id && evidence !== false) {
        const nowIso = new Date().toISOString();
        const { error: reviewError } = await supabase
          .schema("vanguard")
          .from("kr_evidence_review" as any)
          .upsert(
            {
              company_id: company.id,
              consulting_session_id: session.id,
              kr_number: faseIndex + 1,
              action_index: actionIndex,
              action_title: fase.execucoes[actionIndex] ?? null,
              evidence_note: evidence.description ?? null,
              evidence_file_url: evidence.file_url ?? null,
              evidence_file_name: evidence.file_name ?? null,
              evidence_status: "submitted",
              evidence_submitted_at: nowIso,
              evidence_rejection_reason: null,
              evidence_reviewed_at: null,
              evidence_reviewed_by: null,
              updated_at: nowIso,
            } as any,
            { onConflict: "consulting_session_id,kr_number,action_index" },
          );
        if (reviewError) throw reviewError;
      }

      return newProgress;
    },
    onMutate: async ({ faseIndex, actionIndex, evidence }) => {
      const queryKey = ["planejamento-session", company?.id];
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<PlanejamentoSession | null>(queryKey);
      if (prev) {
        const key = String(faseIndex);
        const fase = fases[faseIndex];
        const current = (prev.planning_progress || {})[key] || new Array(fase?.execucoes.length || 0).fill(false);
        const updated = [...current];
        updated[actionIndex] = evidence === false ? false : evidence;
        queryClient.setQueryData(queryKey, {
          ...prev,
          planning_progress: { ...(prev.planning_progress || {}), [key]: updated },
        });
      }
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev !== undefined) {
        queryClient.setQueryData(["planejamento-session", company?.id], context.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["planejamento-session", company?.id] });
    },
  });

  return {
    timeline,
    session,
    fases,
    progress,
    tools,
    overallProgress: computeOverallProgress(fases, progress),
    isLoading: companyLoading || sessionQuery.isLoading,
    hasTimeline: !!timeline && fases.length > 0,
    submitEvidence: submitEvidence.mutate,
    parseMonths,
    companyId: company?.id,
    journeyStatus: company?.journey_status as string | undefined,
  };
}
