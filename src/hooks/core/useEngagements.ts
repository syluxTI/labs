import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { CoreDatabase } from "@/integrations/supabase/core-types";

export type Engagement = CoreDatabase["core"]["Tables"]["engagements"]["Row"];
export type EngagementUpdate =
  CoreDatabase["core"]["Tables"]["engagements"]["Update"];

/**
 * Engagement enriched with resolved company and owner. RLS in Postgres
 * hides rows the user shouldn't see; this hook only decorates.
 *
 * `cs_user_id` is the dedicated CS responsible for the client (column added
 * by migration 20260522120000). `cs_full_name` is resolved via join.
 */
export interface EngagementWithRelations extends Engagement {
  company_name?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
  cs_user_id?: string | null;
  cs_full_name?: string | null;
}

const ENGAGEMENTS_KEY = ["core", "engagements"] as const;

/**
 * Resolve human-readable company + owner labels for a list of engagements.
 * Runs a small pair of cross-schema queries against `shared.companies`
 * and `shared.profiles`, which the product schema cannot FK to directly.
 */
async function decorate(
  rows: Engagement[],
): Promise<EngagementWithRelations[]> {
  if (rows.length === 0) return [];

  const companyIds = Array.from(new Set(rows.map((r) => r.company_id)));
  const ownerIds = Array.from(new Set(rows.map((r) => r.owner_user_id)));
  // cs_user_id pode existir ou não (depende da migration ter rodado).
  // Cast: a coluna foi adicionada por migration; types regenerados depois.
  const csIds = Array.from(
    new Set(
      rows
        .map((r) => (r as Engagement & { cs_user_id?: string | null }).cs_user_id)
        .filter((id): id is string => !!id),
    ),
  );

  const allProfileIds = Array.from(new Set([...ownerIds, ...csIds]));

  const [companiesRes, profilesRes] = await Promise.all([
    supabase.from("companies").select("id, name").in("id", companyIds),
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", allProfileIds),
  ]);

  const companiesById = new Map(
    (companiesRes.data ?? []).map((c) => [c.id, c.name]),
  );
  const profilesById = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p]),
  );

  return rows.map((row) => {
    const profile = profilesById.get(row.owner_user_id);
    const csId =
      (row as Engagement & { cs_user_id?: string | null }).cs_user_id ?? null;
    const csProfile = csId ? profilesById.get(csId) : null;
    return {
      ...row,
      company_name: companiesById.get(row.company_id) ?? null,
      owner_name: profile?.full_name ?? null,
      owner_email: profile?.email ?? null,
      cs_user_id: csId,
      cs_full_name: csProfile?.full_name ?? null,
    };
  });
}

/** List engagements visible to the current user (RLS filters). */
export function useEngagements() {
  return useQuery({
    queryKey: ENGAGEMENTS_KEY,
    queryFn: async () => {
      const { data, error } = await coreClient
        .from("engagements")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return decorate(data ?? []);
    },
  });
}

/** Fetch a single engagement by ID. */
export function useEngagement(engagementId: string | undefined) {
  return useQuery({
    queryKey: [...ENGAGEMENTS_KEY, engagementId],
    queryFn: async () => {
      if (!engagementId) return null;
      const { data, error } = await coreClient
        .from("engagements")
        .select("*")
        .eq("id", engagementId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const [decorated] = await decorate([data]);
      return decorated;
    },
    enabled: !!engagementId,
  });
}

/**
 * Atualiza o CS responsável de um engagement (grava em
 * `core.engagements.cs_user_id`). Passar `null` desvincula. Substitui
 * Substitui o antigo `useUpdateCycleStaff` no novo modelo (CS por
 * engagement, não por ciclo).
 */
export function useUpdateEngagementStaff() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagementId: string;
      cs_user_id: string | null;
    }) => {
      const patch = { cs_user_id: payload.cs_user_id } as EngagementUpdate;
      const { data, error } = await coreClient
        .from("engagements")
        .update(patch)
        .eq("id", payload.engagementId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ENGAGEMENTS_KEY });
      qc.invalidateQueries({ queryKey: [...ENGAGEMENTS_KEY, data.id] });
      qc.invalidateQueries({ queryKey: ["core", "carteira"] });
      qc.invalidateQueries({ queryKey: ["core", "empresas"] });
      qc.invalidateQueries({ queryKey: ["core", "empresa"] });
      qc.invalidateQueries({ queryKey: ["core", "agenda"] });
      qc.invalidateQueries({ queryKey: ["core", "cliente-detalhe"] });
      qc.invalidateQueries({ queryKey: ["core", "portfolio"] });
      toast({ title: "CS responsável atualizado" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao vincular CS",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Update fields of an engagement (staff or owner). */
export function useUpdateEngagement() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { id: string; patch: EngagementUpdate }) => {
      const { data, error } = await coreClient
        .from("engagements")
        .update(payload.patch)
        .eq("id", payload.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ENGAGEMENTS_KEY });
      qc.invalidateQueries({ queryKey: [...ENGAGEMENTS_KEY, data.id] });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao atualizar acompanhamento",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
