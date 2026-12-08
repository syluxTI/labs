import { useRef, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import type {
  IndicatorAnswers,
  DimensionResult,
  BrandClassification,
  BrandAuditSession,
  BrandAuditAiInsights,
} from "@/types/brand-audit";

// ── Save Brand Audit Session ─────────────────────────────────────

interface SaveBrandAuditParams {
  logoStoragePath?: string;
  segment?: string;
  mainProduct?: string;
  answers: IndicatorAnswers;
  overallScore: number;
  overallClassification: BrandClassification;
  dimensionResults: DimensionResult[];
}

export function useSaveBrandAudit() {
  const { profile, company } = useAuthContext();

  return useMutation({
    mutationFn: async (params: SaveBrandAuditParams): Promise<BrandAuditSession> => {
      if (!profile?.id || !company?.id) {
        throw new Error("User or company not found");
      }

      const { data, error } = await supabase
        .schema('vanguard')
        .from("brand_audit_sessions" as any)
        .insert({
          company_id: company.id,
          user_id: profile.id,
          logo_storage_path: params.logoStoragePath || null,
          segment: params.segment || null,
          main_product: params.mainProduct || null,
          answers: params.answers,
          overall_score: params.overallScore,
          overall_classification: params.overallClassification,
          dimension_results: params.dimensionResults,
          ai_status: "pending",
        })
        .select("*")
        .single();

      if (error) throw error;
      return data as unknown as BrandAuditSession;
    },
  });
}

// ── Trigger AI Report Generation ─────────────────────────────────
// The edge function returns 200 immediately and processes in the background.
// Logo analysis is triggered automatically by the edge function after the report completes.

export function useGenerateBrandAuditAi() {
  return useMutation({
    mutationFn: async (sessionId: string): Promise<{ success: boolean }> => {
      const { data, error } = await supabase.functions.invoke("generate-brand-audit-report", {
        body: { brand_audit_session_id: sessionId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
  });
}

// ── Poll Brand Audit Session ─────────────────────────────────────

const MAX_POLL_DURATION_MS = 300_000; // 5 minutes

export function useBrandAuditSession(
  sessionId: string | null,
  options?: { enabled?: boolean },
) {
  const pollStartRef = useRef<number | null>(null);

  // Reset poll timer when sessionId changes
  useEffect(() => {
    pollStartRef.current = sessionId ? Date.now() : null;
  }, [sessionId]);

  return useQuery({
    queryKey: ["brand-audit-session", sessionId],
    queryFn: async (): Promise<BrandAuditSession> => {
      const { data, error } = await supabase
        .schema('vanguard')
        .from("brand_audit_sessions" as any)
        .select("*")
        .eq("id", sessionId!)
        .single();

      if (error) throw error;

      // Auto-fail if polling exceeds max duration
      const session = data as unknown as BrandAuditSession;
      if (
        session.ai_status === "generating" &&
        pollStartRef.current &&
        Date.now() - pollStartRef.current > MAX_POLL_DURATION_MS
      ) {
        return { ...session, ai_status: "failed", ai_error: "Tempo limite excedido. Tente novamente." } as BrandAuditSession;
      }

      return session;
    },
    enabled: !!sessionId && (options?.enabled !== false),
    refetchInterval: (query) => {
      const session = query.state.data as BrandAuditSession | undefined;
      if (!session) return false;
      // Stop polling once terminal or timed out
      if (session.ai_status === "completed" || session.ai_status === "failed") return false;
      // Poll every 3s while generating/pending
      if (session.ai_status === "generating" || session.ai_status === "pending") return 3000;
      return false;
    },
  });
}

// ── Latest Brand Audit for Company ───────────────────────────────

export function useLatestBrandAudit() {
  const { company } = useAuthContext();

  return useQuery({
    queryKey: ["brand-audit-latest", company?.id],
    queryFn: async (): Promise<BrandAuditSession | null> => {
      const { data, error } = await supabase
        .schema('vanguard')
        .from("brand_audit_sessions" as any)
        .select("*")
        .eq("company_id", company!.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return (data as unknown as BrandAuditSession) || null;
    },
    enabled: !!company?.id,
  });
}

// ── Create Draft Session ────────────────────────────────────────

export function useCreateDraftSession() {
  const { profile, company } = useAuthContext();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      segment?: string;
      mainProduct?: string;
    }): Promise<BrandAuditSession> => {
      if (!profile?.id || !company?.id) throw new Error("User or company not found");

      const { data, error } = await supabase
        .schema('vanguard')
        .from("brand_audit_sessions" as any)
        .insert({
          company_id: company.id,
          user_id: profile.id,
          segment: params.segment || null,
          main_product: params.mainProduct || null,
          answers: {},
          ai_status: "pending",
        })
        .select("*")
        .single();

      if (error) throw error;
      return data as unknown as BrandAuditSession;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["brand-audit-latest"] });
    },
  });
}

// ── Update Draft Answers ────────────────────────────────────────

export function useUpdateDraftAnswers() {
  return useMutation({
    mutationFn: async ({
      sessionId,
      answers,
      segment,
      mainProduct,
    }: {
      sessionId: string;
      answers: IndicatorAnswers;
      segment?: string;
      mainProduct?: string;
    }) => {
      const updates: Record<string, any> = { answers };
      if (segment !== undefined) updates.segment = segment;
      if (mainProduct !== undefined) updates.main_product = mainProduct;

      const { error } = await supabase
        .schema('vanguard')
        .from("brand_audit_sessions" as any)
        .update(updates)
        .eq("id", sessionId);

      if (error) throw error;
    },
  });
}

// ── Finalize Session (scores + trigger AI) ──────────────────────

export function useFinalizeSession() {
  return useMutation({
    mutationFn: async ({
      sessionId,
      answers,
      logoStoragePath,
      segment,
      mainProduct,
      overallScore,
      overallClassification,
      dimensionResults,
    }: {
      sessionId: string;
      answers: IndicatorAnswers;
      logoStoragePath?: string;
      segment?: string;
      mainProduct?: string;
      overallScore: number;
      overallClassification: BrandClassification;
      dimensionResults: DimensionResult[];
    }): Promise<void> => {
      const updates: Record<string, any> = {
        answers,
        overall_score: overallScore,
        overall_classification: overallClassification,
        dimension_results: dimensionResults,
      };
      if (logoStoragePath) updates.logo_storage_path = logoStoragePath;
      if (segment !== undefined) updates.segment = segment;
      if (mainProduct !== undefined) updates.main_product = mainProduct;

      const { error } = await supabase
        .schema('vanguard')
        .from("brand_audit_sessions" as any)
        .update(updates)
        .eq("id", sessionId);

      if (error) throw error;
    },
  });
}
