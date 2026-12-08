import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

// Mirrors the CORE Fase 5 evidence-review flow (src/hooks/core/usePlanProgress.ts)
// for the Vanguard KR planning. Rows live in vanguard.kr_evidence_review, keyed by
// (consulting_session_id, kr_number, action_index). Accessed via `.schema('vanguard')`
// + `as any` like the rest of the Vanguard tables until vanguard-types.ts is regenerated.

export type KrEvidenceStatus = "submitted" | "approved" | "rejected";

export interface KrEvidenceReview {
  id: string;
  company_id: string;
  consulting_session_id: string;
  kr_number: number;
  action_index: number;
  action_title: string | null;
  evidence_note: string | null;
  evidence_file_url: string | null;
  evidence_file_name: string | null;
  evidence_status: KrEvidenceStatus;
  evidence_rejection_reason: string | null;
  evidence_submitted_at: string | null;
  evidence_reviewed_at: string | null;
  evidence_reviewed_by: string | null;
}

export interface KrEvidenceRejection {
  id: string;
  review_id: string;
  kr_number: number;
  action_index: number;
  action_title: string | null;
  evidence_note: string | null;
  evidence_file_url: string | null;
  evidence_file_name: string | null;
  evidence_submitted_at: string | null;
  rejection_reason: string;
  rejected_by: string | null;
  rejected_at: string;
}

/** A link inside a consultant feedback entry. */
export interface KrFeedbackLink {
  title?: string | null;
  url: string;
}

/** An uploaded document inside a consultant feedback entry (path in diagnostic-materials). */
export interface KrFeedbackAttachment {
  path: string;
  name: string;
  type?: string | null;
  size?: number | null;
}

/** One consultant feedback message on a KR action (BRL-145). */
export interface KrEvidenceFeedback {
  id: string;
  review_id: string | null;
  company_id: string;
  consulting_session_id: string;
  kr_number: number;
  action_index: number;
  decision: "approved" | "rejected" | null;
  feedback_text: string | null;
  links: KrFeedbackLink[];
  attachments: KrFeedbackAttachment[];
  created_by: string | null;
  created_at: string;
}

/** Payload the consultant composes alongside an approve/reject decision. */
export interface KrFeedbackInput {
  text?: string | null;
  links?: KrFeedbackLink[];
  attachments?: KrFeedbackAttachment[];
}

/** True when the feedback has any text, link or attachment worth persisting. */
export function hasFeedbackContent(fb?: KrFeedbackInput | null): boolean {
  if (!fb) return false;
  return (
    !!fb.text?.trim() ||
    (fb.links?.length ?? 0) > 0 ||
    (fb.attachments?.length ?? 0) > 0
  );
}

/** Map key for a single action's review row. */
export function krActionKey(krNumber: number, actionIndex: number): string {
  return `${krNumber}:${actionIndex}`;
}

const reviewKey = (sessionId?: string) => ["kr-evidence-review", sessionId];
const rejectionsKey = (sessionId?: string) => ["kr-evidence-rejections", sessionId];
const feedbackKey = (sessionId?: string) => ["kr-evidence-feedback", sessionId];

/**
 * All review rows for a planning (devolutiva) session, keyed by `${kr}:${action}`.
 * Used by both the client (Planejamento) and the consultant (ClientePlanejamento).
 */
export function useKrEvidenceReview(sessionId?: string) {
  return useQuery({
    queryKey: reviewKey(sessionId),
    queryFn: async (): Promise<Record<string, KrEvidenceReview>> => {
      const { data, error } = await supabase
        .schema("vanguard")
        .from("kr_evidence_review" as any)
        .select("*")
        .eq("consulting_session_id", sessionId!);
      if (error) throw error;
      const map: Record<string, KrEvidenceReview> = {};
      for (const row of (data as unknown as KrEvidenceReview[]) || []) {
        map[krActionKey(row.kr_number, row.action_index)] = row;
      }
      return map;
    },
    enabled: !!sessionId,
  });
}

/**
 * Rejection history grouped by `${kr}:${action}`, newest first. Lets the consultant
 * compare what the client resubmitted against what was rejected before.
 */
export function useKrEvidenceRejections(sessionId?: string) {
  return useQuery({
    queryKey: rejectionsKey(sessionId),
    queryFn: async (): Promise<Record<string, KrEvidenceRejection[]>> => {
      const { data, error } = await supabase
        .schema("vanguard")
        .from("kr_evidence_rejections" as any)
        .select("*")
        .eq("consulting_session_id", sessionId!)
        .order("rejected_at", { ascending: false });
      if (error) throw error;
      const map: Record<string, KrEvidenceRejection[]> = {};
      for (const row of (data as unknown as KrEvidenceRejection[]) || []) {
        const key = krActionKey(row.kr_number, row.action_index);
        (map[key] ||= []).push(row);
      }
      return map;
    },
    enabled: !!sessionId,
  });
}

/**
 * Consultant feedback thread per action, keyed by `${kr}:${action}`, newest first.
 * Read by both the client (Planejamento) and the consultant (ClientePlanejamento).
 */
export function useKrEvidenceFeedback(sessionId?: string) {
  return useQuery({
    queryKey: feedbackKey(sessionId),
    queryFn: async (): Promise<Record<string, KrEvidenceFeedback[]>> => {
      const { data, error } = await supabase
        .schema("vanguard")
        .from("kr_evidence_feedback" as any)
        .select("*")
        .eq("consulting_session_id", sessionId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const map: Record<string, KrEvidenceFeedback[]> = {};
      for (const row of (data as unknown as KrEvidenceFeedback[]) || []) {
        const key = krActionKey(row.kr_number, row.action_index);
        (map[key] ||= []).push({
          ...row,
          links: Array.isArray(row.links) ? row.links : [],
          attachments: Array.isArray(row.attachments) ? row.attachments : [],
        });
      }
      return map;
    },
    enabled: !!sessionId,
  });
}

/** Identity of the action being reviewed, used to create the review row on demand. */
export interface KrEvidenceIdentity {
  companyId: string;
  sessionId: string;
  krNumber: number;
  actionIndex: number;
  actionTitle?: string | null;
  evidenceNote?: string | null;
  evidenceFileUrl?: string | null;
  evidenceFileName?: string | null;
  evidenceSubmittedAt?: string | null;
}

/**
 * Consultant mutation: approve or reject a KR evidence. Rejection requires a reason
 * (feedback). Approving the last pending action of a KR advances the client's journey
 * to the meeting gate — handled server-side by the advance_kr_gate_on_approval trigger,
 * so the client stays blocked until every action is approved.
 *
 * When the action has no review row yet (legacy data the client completed before this
 * feature existed), the row is created on the fly from the submission snapshot.
 */
export function useReviewKrEvidence(sessionId?: string) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      reviewId,
      identity,
      decision,
      reason,
      feedback,
    }: {
      reviewId?: string | null;
      identity: KrEvidenceIdentity;
      decision: "approved" | "rejected";
      reason?: string | null;
      /** Optional rich feedback (text + links + documents) to append to the action's thread. */
      feedback?: KrFeedbackInput | null;
    }) => {
      if (!user?.id) throw new Error("Not authenticated");
      const nowIso = new Date().toISOString();
      const statusPatch = {
        evidence_status: decision,
        evidence_reviewed_by: user.id,
        evidence_reviewed_at: nowIso,
        evidence_rejection_reason:
          decision === "rejected" ? (reason?.trim() || "Sem justificativa") : null,
      };

      // 1. Persist the decision, capturing the review row id either way.
      let resolvedReviewId = reviewId ?? null;
      if (reviewId) {
        const { error } = await supabase
          .schema("vanguard")
          .from("kr_evidence_review" as any)
          .update(statusPatch as any)
          .eq("id", reviewId);
        if (error) throw error;
      } else {
        // No row yet — create it from the completed-action snapshot, returning its id.
        const { data, error } = await supabase
          .schema("vanguard")
          .from("kr_evidence_review" as any)
          .upsert(
            {
              company_id: identity.companyId,
              consulting_session_id: identity.sessionId,
              kr_number: identity.krNumber,
              action_index: identity.actionIndex,
              action_title: identity.actionTitle ?? null,
              evidence_note: identity.evidenceNote ?? null,
              evidence_file_url: identity.evidenceFileUrl ?? null,
              evidence_file_name: identity.evidenceFileName ?? null,
              evidence_submitted_at: identity.evidenceSubmittedAt ?? nowIso,
              updated_at: nowIso,
              ...statusPatch,
            } as any,
            { onConflict: "consulting_session_id,kr_number,action_index" },
          )
          .select("id")
          .single();
        if (error) throw error;
        resolvedReviewId = (data as any)?.id ?? null;
      }

      // 2. Append a feedback message to the thread when the consultant wrote one.
      if (hasFeedbackContent(feedback)) {
        const { error: fbError } = await supabase
          .schema("vanguard")
          .from("kr_evidence_feedback" as any)
          .insert({
            review_id: resolvedReviewId,
            company_id: identity.companyId,
            consulting_session_id: identity.sessionId,
            kr_number: identity.krNumber,
            action_index: identity.actionIndex,
            decision,
            feedback_text: feedback!.text?.trim() || null,
            links: feedback!.links ?? [],
            attachments: feedback!.attachments ?? [],
            created_by: user.id,
          } as any);
        if (fbError) throw fbError;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reviewKey(sessionId) });
      queryClient.invalidateQueries({ queryKey: rejectionsKey(sessionId) });
      queryClient.invalidateQueries({ queryKey: feedbackKey(sessionId) });
      // Gate may have advanced — let any journey-driven views refetch.
      queryClient.invalidateQueries({ queryKey: ["company"] });
    },
  });
}

/**
 * Consultant mutation: remove a feedback message they posted by mistake. RLS only lets
 * staff delete their own rows (created_by = auth.uid()).
 */
export function useDeleteKrFeedback(sessionId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (feedbackId: string) => {
      const { error } = await supabase
        .schema("vanguard")
        .from("kr_evidence_feedback" as any)
        .delete()
        .eq("id", feedbackId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: feedbackKey(sessionId) });
    },
  });
}
