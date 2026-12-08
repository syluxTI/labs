import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import type {
  BrlMatchProfile,
  BrlMatchProfileWithCompany,
  MatchProfileFormData,
} from "@/components/match/types";
import { compareByMatchDisplayName } from "@/components/match/display-name";
import {
  attachRelationsToProfiles,
  fetchMatchCompanyCards,
  syncProfileProducts,
  PROFILES_KEY,
  MY_PROFILE_KEY,
  PROFILE_BY_COMPANY_KEY,
  COMPANIES_WITHOUT_PROFILE_KEY,
} from "./match-helpers";

export interface CompanyWithoutMatchProfile {
  id: string;
  name: string | null;
  trading_name: string | null;
  segment: string | null;
  logo_url: string | null;
  journey_status: string | null;
}

// `companies` is exposed as a public view over `shared.companies`. We use a
// two-step join so the embedded relation works regardless of FK metadata.
//
// Ordenação alfabética (TI-429): não dá pra fazer no `.order()` do Postgrest
// porque o nome exibido é uma cadeia de fallback que mistura duas tabelas
// (match.profiles.display_name → companies.trading_name → companies.name).
// Ordenamos em memória, depois do join manual, com o mesmo nome que a UI usa.
async function fetchPublishedProfiles(): Promise<BrlMatchProfileWithCompany[]> {
  const { data: profiles, error } = await (matchClient as any)
    .from("profiles")
    .select("*")
    .eq("is_published", true);
  if (error) throw error;

  const list = (profiles ?? []) as BrlMatchProfile[];
  if (list.length === 0) return [];

  // Cliente não lê `companies` de outra empresa (RLS): o nome vem da RPC.
  const companies = await fetchMatchCompanyCards(list.map((p) => p.company_id));

  const byId = new Map(companies.map((c) => [c.id, c]));
  const withCompany = list.map((p) => ({ ...p, company: byId.get(p.company_id) ?? null }));
  const withRelations = await attachRelationsToProfiles(withCompany);
  return withRelations.sort(compareByMatchDisplayName);
}

async function fetchAllProfilesForStaff(): Promise<BrlMatchProfileWithCompany[]> {
  const { data: profiles, error } = await (matchClient as any)
    .from("profiles")
    .select("*");
  if (error) throw error;

  const list = (profiles ?? []) as BrlMatchProfile[];
  if (list.length === 0) return [];

  const ids = list.map((p) => p.company_id);
  const { data: companies } = await supabase
    .from("companies")
    .select("id, name, trading_name, logo_url, segment, website, instagram_handle")
    .in("id", ids);

  const byId = new Map((companies ?? []).map((c: any) => [c.id, c]));
  const withCompany = list.map((p) => ({ ...p, company: byId.get(p.company_id) ?? null }));
  const withRelations = await attachRelationsToProfiles(withCompany);
  return withRelations.sort(compareByMatchDisplayName);
}

export function useMatchProfiles(opts: { staffMode?: boolean } = {}) {
  return useQuery({
    queryKey: [...PROFILES_KEY, opts.staffMode ? "staff" : "client"],
    queryFn: () => (opts.staffMode ? fetchAllProfilesForStaff() : fetchPublishedProfiles()),
  });
}

export function useMyMatchProfile(companyIdOverride?: string | null) {
  const { company } = useAuthContext();
  const companyId = companyIdOverride ?? (company?.id ?? null);
  return useQuery({
    enabled: !!companyId,
    queryKey: [...MY_PROFILE_KEY, companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await (matchClient as any)
        .from("profiles")
        .select("*")
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const [withTags] = await attachRelationsToProfiles([data as BrlMatchProfile]);
      return withTags;
    },
  });
}

export function useMatchProfileByCompany(companyId: string | null | undefined) {
  return useQuery({
    enabled: !!companyId,
    queryKey: [...PROFILE_BY_COMPANY_KEY, companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await (matchClient as any)
        .from("profiles")
        .select("*")
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const [withTags] = await attachRelationsToProfiles([data as BrlMatchProfile]);
      return withTags;
    },
  });
}

/**
 * Upsert do PRÓPRIO cliente — não toca em tags. Tags só são gerenciadas por
 * admin/cs/consultor via `useStaffUpsertMatchProfile`. Produtos o cliente edita.
 */
export function useUpsertMyMatchProfile() {
  const qc = useQueryClient();
  const { company, user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: MatchProfileFormData) => {
      if (!company?.id) throw new Error("No company");

      // Cliente não manda tag_ids nem program; o backend mantém o que já existe.
      // products também sai do upsert do profile principal — sincronizado depois.
      const {
        tag_ids: _ignoredTags,
        program: _ignoredProgram,
        products,
        ...rest
      } = payload;
      const row: any = {
        ...rest,
        company_id: company.id,
        last_edited_by: user?.id ?? null,
      };
      // Stamp unpublished_at when switching off; clear it when re-publishing.
      const { data: existing } = await (matchClient as any)
        .from("profiles")
        .select("is_published")
        .eq("company_id", company.id)
        .maybeSingle();

      if (existing && existing.is_published && !payload.is_published) {
        row.unpublished_at = new Date().toISOString();
      } else if (payload.is_published) {
        row.unpublished_at = null;
      }

      const { data: upserted, error } = await (matchClient as any)
        .from("profiles")
        .upsert(row, { onConflict: "company_id" })
        .select("id")
        .single();
      if (error) throw error;

      const profileId = upserted?.id as string | undefined;
      if (!profileId) throw new Error("Falha ao recuperar id do perfil");

      await syncProfileProducts(profileId, products);
    },
    onSuccess: () => {
      toast.success("Perfil atualizado");
      qc.invalidateQueries({ queryKey: MY_PROFILE_KEY });
      qc.invalidateQueries({ queryKey: PROFILES_KEY });
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

/**
 * Upsert de staff (admin/cs/consultor): grava perfil + sincroniza as tags via
 * match.profile_tags. Não escreve mais em `categories`.
 */
export function useStaffUpsertMatchProfile() {
  const qc = useQueryClient();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: MatchProfileFormData & { company_id: string }) => {
      const { tag_ids, products, ...rest } = payload;
      const row: any = {
        ...rest,
        last_edited_by: user?.id ?? null,
      };
      const { data: upserted, error } = await (matchClient as any)
        .from("profiles")
        .upsert(row, { onConflict: "company_id" })
        .select("id")
        .single();
      if (error) throw error;

      const profileId = upserted?.id as string | undefined;
      if (!profileId) throw new Error("Falha ao recuperar id do perfil");

      // Sincroniza tags: apaga as atuais e re-insere as escolhidas. O trigger
      // garante o limite de 5 — bloqueia o INSERT se tentarem ultrapassar.
      const { error: delErr } = await (matchClient as any)
        .from("profile_tags")
        .delete()
        .eq("profile_id", profileId);
      if (delErr) throw delErr;

      const unique = Array.from(new Set(tag_ids)).slice(0, 5);
      if (unique.length > 0) {
        const rows = unique.map((tag_id) => ({ profile_id: profileId, tag_id }));
        const { error: insErr } = await (matchClient as any)
          .from("profile_tags")
          .insert(rows);
        if (insErr) throw insErr;
      }

      await syncProfileProducts(profileId, products);
    },
    onSuccess: () => {
      toast.success("Perfil atualizado");
      qc.invalidateQueries({ queryKey: PROFILES_KEY });
      qc.invalidateQueries({ queryKey: PROFILE_BY_COMPANY_KEY });
      qc.invalidateQueries({ queryKey: MY_PROFILE_KEY });
      qc.invalidateQueries({ queryKey: COMPANIES_WITHOUT_PROFILE_KEY });
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

/**
 * Lista empresas ativas que ainda NÃO têm um perfil em match.profiles.
 * Usada pelo painel admin/cs/consultor pra criar perfis de empresas que entraram
 * depois do backfill original.
 */
export function useCompaniesWithoutMatchProfile() {
  return useQuery({
    queryKey: COMPANIES_WITHOUT_PROFILE_KEY,
    queryFn: async (): Promise<CompanyWithoutMatchProfile[]> => {
      const { data: existingProfiles, error: profilesErr } = await (matchClient as any)
        .from("profiles")
        .select("company_id");
      if (profilesErr) throw profilesErr;

      const existingIds = new Set(
        (existingProfiles ?? []).map((p: { company_id: string }) => p.company_id),
      );

      const { data: companies, error: companiesErr } = await supabase
        .from("companies")
        .select("id, name, trading_name, segment, logo_url, journey_status, is_active")
        .eq("is_active", true)
        .in("journey_status", ["active", "onboarding", "renewed"]);
      if (companiesErr) throw companiesErr;

      return ((companies ?? []) as CompanyWithoutMatchProfile[])
        .filter((c) => !existingIds.has(c.id))
        .sort((a, b) =>
          (a.trading_name || a.name || "").localeCompare(b.trading_name || b.name || ""),
        );
    },
  });
}
