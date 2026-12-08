import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useAuthContext } from "@/contexts/AuthContext";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import type { Pilar } from "@/lib/core-methodology";
import { separarSync, type PlanoKanbanRow } from "@/lib/core/plano-kanban";

/** Estado do ciclo de revisão da prova de execução. */
export type EvidenceStatus = "draft" | "submitted" | "approved" | "rejected";

export type PlanActionProgress =
  CoreDatabase["core"]["Tables"]["plan_action_progress"]["Row"];
export type PlanActionInsert =
  CoreDatabase["core"]["Tables"]["plan_action_progress"]["Insert"];

const progressKey = (cycleId: string, pilar?: Pilar) =>
  ["core", "plan_progress", cycleId, pilar ?? "all"] as const;

const rejectionsKey = (cycleId: string) =>
  ["core", "plan_evidence_rejections", cycleId] as const;

/** All action-progress rows for a cycle, optionally filtered by pilar. */
export function usePlanProgress(
  cycleId: string | undefined,
  pilar?: Pilar,
) {
  return useQuery({
    queryKey: cycleId
      ? progressKey(cycleId, pilar)
      : ["core", "plan_progress", "none"],
    queryFn: async () => {
      if (!cycleId) return [];
      let query = coreClient
        .from("plan_action_progress")
        .select("*")
        .eq("cycle_id", cycleId)
        .order("week_number", { ascending: true });
      if (pilar) query = query.eq("pilar", pilar);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!cycleId,
  });
}

/**
 * Sincroniza as ações do Plano de 16 Semanas com o Kanban da fase 5
 * (`plan_action_progress`). Idempotente e SEM perder progresso: ação nova
 * entra em "pending"; ação que já virou card só atualiza texto/semana/dono
 * (status e evidências ficam intactos). Chamado ao aprovar o Plano na
 * Arquitetura e pelo botão "Sincronizar com o plano" do Kanban.
 */
export function useSyncPlanoKanban() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { cycleId: string; rows: PlanoKanbanRow[] }) => {
      if (payload.rows.length === 0)
        return { inseridas: 0, atualizadas: 0, cycleId: payload.cycleId };
      // Casts: o client do schema core cai em SelectQueryError nos genéricos
      // (workaround padrão do repo, ver academiaDb.ts).
      const tabela = coreClient.from("plan_action_progress") as unknown as {
        select: (cols: string) => {
          eq: (c: string, v: string) => PromiseLike<{ data: Array<{ pilar: string; action_key: string | null }> | null; error: Error | null }>;
        };
        insert: (rows: unknown[]) => PromiseLike<{ error: Error | null }>;
        update: (v: Record<string, unknown>) => {
          eq: (c: string, v: string) => {
            eq: (c: string, v: string) => {
              eq: (c: string, v: string) => PromiseLike<{ error: Error | null }>;
            };
          };
        };
      };
      const { data: existentes, error: selErr } = await tabela
        .select("pilar, action_key")
        .eq("cycle_id", payload.cycleId);
      if (selErr) throw selErr;
      const chaves = new Set(
        (existentes ?? []).map((r) => `${r.pilar}:${r.action_key}`),
      );
      const { inserir, atualizar } = separarSync(payload.rows, chaves);

      if (inserir.length > 0) {
        const { error } = await (coreClient
          .from("plan_action_progress") as unknown as {
          insert: (rows: unknown[]) => PromiseLike<{ error: Error | null }>;
        }).insert(inserir);
        if (error) throw error;
      }
      for (const r of atualizar) {
        const { error } = await tabela
          .update({
            title: r.title,
            week_number: r.week_number,
            owner_name: r.owner_name,
          })
          .eq("cycle_id", payload.cycleId)
          .eq("pilar", r.pilar)
          .eq("action_key", r.action_key);
        if (error) throw error;
      }
      return {
        inseridas: inserir.length,
        atualizadas: atualizar.length,
        cycleId: payload.cycleId,
      };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({
        queryKey: ["core", "plan_progress", res.cycleId],
      });
      toast({
        title: "Plano sincronizado com o Kanban",
        description: `${res.inseridas} tarefa(s) criada(s), ${res.atualizadas} atualizada(s).`,
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao sincronizar plano",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Update the status / evidence of a single action. */
export function useUpdatePlanAction() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      id: string;
      status: PlanActionProgress["status"];
      evidence_url?: string | null;
      evidence_note?: string | null;
    }) => {
      // Only overwrite evidence fields if explicitly provided so a status
      // change (e.g. backlog → em execução) doesn't wipe an attached note.
      const patch: Partial<PlanActionInsert> = {
        status: payload.status,
        completed_at:
          payload.status === "done" ? new Date().toISOString() : null,
      };
      if (payload.evidence_url !== undefined) {
        patch.evidence_url = payload.evidence_url;
      }
      if (payload.evidence_note !== undefined) {
        patch.evidence_note = payload.evidence_note;
      }
      const { data, error } = await coreClient
        .from("plan_action_progress")
        .update(patch)
        .eq("id", payload.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({
        queryKey: ["core", "plan_progress", data.cycle_id],
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao atualizar ação",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Submit / update the evidence fields on a task. Used by leaders (and the
 * dono) to attach proof — note + arquivos (evidence_file_paths) e/ou link
 * externo (evidence_url).
 *
 * `evidence_status` controla o ciclo de revisão:
 *   • "draft"     → salvar rascunho (não entra na fila do consultor).
 *   • "submitted" → enviar para avaliação (carimba submitted_at e limpa
 *                   qualquer rejeição anterior).
 *
 * Per CORE methodology, submitting evidence does NOT change the task's
 * Kanban `status`/`completed_at` — mover o card é outro gesto, no quadro.
 */
export function useSubmitTaskEvidence() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      id: string;
      evidence_url?: string | null;
      evidence_file_paths?: string[] | null;
      evidence_note?: string | null;
      evidence_status?: Extract<EvidenceStatus, "draft" | "submitted">;
    }) => {
      const patch: Partial<PlanActionInsert> = {};
      if (payload.evidence_url !== undefined) {
        patch.evidence_url = payload.evidence_url;
      }
      if (payload.evidence_file_paths !== undefined) {
        patch.evidence_file_paths = payload.evidence_file_paths;
      }
      if (payload.evidence_note !== undefined) {
        patch.evidence_note = payload.evidence_note;
      }
      if (payload.evidence_status !== undefined) {
        patch.evidence_status = payload.evidence_status;
        // Sair de "rejected" → limpa a justificativa antiga.
        patch.evidence_rejection_reason = null;
        if (payload.evidence_status === "submitted") {
          patch.evidence_submitted_at = new Date().toISOString();
        }
      }
      const { data, error } = await coreClient
        .from("plan_action_progress")
        .update(patch)
        .eq("id", payload.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({
        queryKey: ["core", "plan_progress", data.cycle_id],
      });
      if (data.evidence_status === "draft") {
        toast({
          title: "Rascunho salvo",
          description: "A prova ainda não foi enviada para avaliação.",
        });
      } else {
        toast({
          title: "Prova enviada para avaliação",
          description: "O consultor vai aprovar ou pedir ajustes.",
        });
      }
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao salvar prova",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Consultor avalia a prova enviada pelo líder: aprova ou rejeita com
 * justificativa. Não move o card — após aprovar, o consultor arrasta o
 * card para Concluído. A rejeição avisa o líder via o estado do card +
 * a justificativa (evidence_rejection_reason), até ele reenviar.
 */
export function useReviewTaskEvidence() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: {
      id: string;
      decision: Extract<EvidenceStatus, "approved" | "rejected">;
      reason?: string | null;
    }) => {
      const patch: Partial<PlanActionInsert> = {
        evidence_status: payload.decision,
        evidence_reviewed_by: user?.id ?? null,
        evidence_reviewed_at: new Date().toISOString(),
        evidence_rejection_reason:
          payload.decision === "rejected"
            ? payload.reason?.trim() || "Sem justificativa"
            : null,
      };
      const { data, error } = await coreClient
        .from("plan_action_progress")
        .update(patch)
        .eq("id", payload.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({
        queryKey: ["core", "plan_progress", data.cycle_id],
      });
      if (data.evidence_status === "rejected") {
        // A trigger no banco acabou de gravar uma nova entrada no histórico.
        qc.invalidateQueries({ queryKey: rejectionsKey(data.cycle_id) });
      }
      toast(
        data.evidence_status === "approved"
          ? {
              title: "Prova aprovada",
              description: "Você já pode mover o card para Concluído.",
            }
          : {
              title: "Prova rejeitada",
              description: "O líder foi avisado para revisar e reenviar.",
            },
      );
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao avaliar prova",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

export type EvidenceRejection =
  CoreDatabase["core"]["Tables"]["plan_action_evidence_rejections"]["Row"] & {
    /** Nome do consultor que rejeitou, resolvido em shared.profiles. */
    rejected_by_name: string | null;
  };

/**
 * Histórico de rejeições de provas do ciclo, agrupado por tarefa
 * (progress_id), mais recente primeiro. Alimentado por trigger no banco a
 * cada rejeição do consultor — visível para dono, líder e staff (RLS).
 */
export function useEvidenceRejections(cycleId: string | undefined) {
  return useQuery({
    queryKey: cycleId
      ? rejectionsKey(cycleId)
      : ["core", "plan_evidence_rejections", "none"],
    queryFn: async (): Promise<Map<string, EvidenceRejection[]>> => {
      if (!cycleId) return new Map();
      const { data: rows, error } = await coreClient
        .from("plan_action_evidence_rejections")
        .select("*")
        .eq("cycle_id", cycleId)
        .order("rejected_at", { ascending: false });
      if (error) throw error;
      if (!rows || rows.length === 0) return new Map();

      // Resolve quem rejeitou (shared.profiles) — mesmo padrão de
      // useParticipants.
      const ids = Array.from(
        new Set(rows.map((r) => r.rejected_by).filter(Boolean)),
      ) as string[];
      const byId = new Map<string, string | null>();
      if (ids.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", ids);
        for (const p of profiles ?? []) {
          byId.set(p.id, p.full_name || p.email);
        }
      }

      const grouped = new Map<string, EvidenceRejection[]>();
      for (const r of rows) {
        const entry: EvidenceRejection = {
          ...r,
          rejected_by_name: r.rejected_by
            ? byId.get(r.rejected_by) ?? null
            : null,
        };
        const list = grouped.get(r.progress_id);
        if (list) list.push(entry);
        else grouped.set(r.progress_id, [entry]);
      }
      return grouped;
    },
    enabled: !!cycleId,
  });
}

/** Summary counters for a pilar — used in dashboards. */
export function summarizeProgress(rows: PlanActionProgress[]) {
  const total = rows.length;
  const done = rows.filter((r) => r.status === "done").length;
  const in_progress = rows.filter((r) => r.status === "in_progress").length;
  const blocked = rows.filter((r) => r.status === "blocked").length;
  const cancelled = rows.filter((r) => r.status === "cancelled").length;
  const pending = total - done - in_progress - blocked;
  // Ações canceladas saem do escopo do plano — não entram no denominador da
  // execução (senão um cancelamento derrubaria a % como se fosse trabalho não
  // feito). execution_rate = done / (total − cancelled).
  const effectiveTotal = total - cancelled;
  const execution_rate = effectiveTotal > 0 ? done / effectiveTotal : 0;
  return { total, done, in_progress, blocked, cancelled, pending, execution_rate };
}
