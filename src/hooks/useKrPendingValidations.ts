import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export interface KrPendingValidations {
  total: number;
  /** company_id → number of KR evidences awaiting this consultant's validation. */
  byCompany: Record<string, number>;
}

/**
 * Pending KR evidence validations (evidence_status='submitted') across the
 * consultant's carteira — companies where they are the consultant. Powers the
 * sidebar counter and the per-company badge in the Empresas list so the
 * consultant knows where to act without opening each client.
 *
 * CS is read-only on validation (only consultant/admin approve), so the query
 * is disabled for CS users.
 */
export function useKrPendingValidations() {
  const { user, isCS } = useAuthContext();
  const enabled = !!user?.id && !isCS;

  return useQuery({
    queryKey: ["kr-pending-validations", user?.id],
    queryFn: async (): Promise<KrPendingValidations> => {
      // Carteira = companies where I'm the consultant on a session.
      const { data: sessions, error: sessionsError } = await supabase
        .from("consulting_sessions")
        .select("company_id")
        .eq("consultant_id", user!.id);
      if (sessionsError) throw sessionsError;

      const companyIds = Array.from(
        new Set((sessions || []).map((s) => s.company_id).filter(Boolean)),
      );
      if (companyIds.length === 0) return { total: 0, byCompany: {} };

      const { data, error } = await supabase
        .schema("vanguard")
        .from("kr_evidence_review" as any)
        .select("company_id")
        .eq("evidence_status", "submitted")
        .in("company_id", companyIds);
      if (error) throw error;

      const byCompany: Record<string, number> = {};
      for (const row of (data as unknown as { company_id: string }[]) || []) {
        byCompany[row.company_id] = (byCompany[row.company_id] || 0) + 1;
      }
      const total = Object.values(byCompany).reduce((a, b) => a + b, 0);
      return { total, byCompany };
    },
    enabled,
    staleTime: 60_000,
  });
}
