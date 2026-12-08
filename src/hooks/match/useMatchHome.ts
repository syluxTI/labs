import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";
import { fetchMatchCompanyCards, type MatchCompanyCard } from "./match-helpers";

// ============================================================================
// Profile views — tracking de visualizações
// ============================================================================

const VIEWS_KEY = ["match-profile-views"] as const;

export interface ProfileViewStats {
  total: number;
  last7Days: number;
  prev7Days: number;
  delta: number; // (last7 - prev7) / prev7 (0 se prev7=0)
  /** Série diária dos últimos 7 dias (índice 0 = 6 dias atrás, índice 6 = hoje) */
  series7d: number[];
}

// Helper compartilhado: bucketiza ISO timestamps em 7 dias (D-6 ... D0).
export function bucketLast7Days(timestamps: (string | null | undefined)[]): number[] {
  const buckets = [0, 0, 0, 0, 0, 0, 0];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const startMs = today.getTime() - 6 * 24 * 60 * 60 * 1000;
  for (const iso of timestamps) {
    if (!iso) continue;
    const t = new Date(iso).getTime();
    if (t < startMs) continue;
    const dayIdx = Math.floor((t - startMs) / (24 * 60 * 60 * 1000));
    if (dayIdx >= 0 && dayIdx < 7) buckets[dayIdx]++;
  }
  return buckets;
}

export function useMyProfileViews(companyIdOverride?: string | null) {
  const { company } = useAuthContext();
  const companyId = companyIdOverride ?? (company?.id ?? null);
  return useQuery({
    enabled: !!companyId,
    queryKey: [...VIEWS_KEY, "mine", companyId],
    queryFn: async (): Promise<ProfileViewStats> => {
      const empty: ProfileViewStats = {
        total: 0,
        last7Days: 0,
        prev7Days: 0,
        delta: 0,
        series7d: [0, 0, 0, 0, 0, 0, 0],
      };
      if (!companyId) return empty;

      const { data: profile, error: profileErr } = await (matchClient as any)
        .from("profiles")
        .select("id")
        .eq("company_id", companyId)
        .maybeSingle();
      if (profileErr) throw profileErr;
      if (!profile?.id) return empty;

      const now = Date.now();
      const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
      const fourteenDaysAgo = new Date(now - 14 * 24 * 60 * 60 * 1000).toISOString();

      const [totalRes, prev7Res, recentRes] = await Promise.all([
        (matchClient as any)
          .from("profile_views")
          .select("id", { count: "exact", head: true })
          .eq("profile_id", profile.id),
        (matchClient as any)
          .from("profile_views")
          .select("id", { count: "exact", head: true })
          .eq("profile_id", profile.id)
          .gte("viewed_at", fourteenDaysAgo)
          .lt("viewed_at", sevenDaysAgo),
        (matchClient as any)
          .from("profile_views")
          .select("viewed_at")
          .eq("profile_id", profile.id)
          .gte("viewed_at", sevenDaysAgo)
          .order("viewed_at", { ascending: true }),
      ]);

      const series7d = bucketLast7Days(
        ((recentRes.data ?? []) as Array<{ viewed_at: string | null }>).map(
          (r) => r.viewed_at,
        ),
      );
      const last7 = series7d.reduce((a, b) => a + b, 0);
      const total = totalRes.count ?? 0;
      const prev7 = prev7Res.count ?? 0;
      const delta = prev7 > 0 ? (last7 - prev7) / prev7 : last7 > 0 ? 1 : 0;
      return { total, last7Days: last7, prev7Days: prev7, delta, series7d };
    },
    staleTime: 60_000,
  });
}

export interface LogViewParams {
  profileId: string;
  source?: "browse" | "search" | "direct" | "destaque" | string;
}

export function useLogProfileView() {
  const { user, company } = useAuthContext();
  return useMutation({
    mutationFn: async ({ profileId, source }: LogViewParams) => {
      if (!profileId) return;
      const { error } = await (matchClient as any)
        .from("profile_views")
        .insert({
          profile_id: profileId,
          viewer_user_id: user?.id ?? null,
          viewer_company_id: company?.id ?? null,
          source: source ?? null,
        });
      if (error && !String(error.message).toLowerCase().includes("row-level security")) {
        // silenciar falhas (RLS, sem auth) — view tracking não é crítico
        console.warn("[useLogProfileView]", error.message);
      }
    },
  });
}

// ============================================================================
// Banners — sidebar BRL agendado pelo admin
// ============================================================================

const BANNERS_KEY = ["match-banners"] as const;

export interface MatchBanner {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  cta_label: string;
  cta_url: string | null;
  starts_at: string;
  ends_at: string | null;
  sort_order: number;
  active: boolean;
}

export function useActiveBanners() {
  return useQuery({
    queryKey: [...BANNERS_KEY, "active"],
    queryFn: async (): Promise<MatchBanner[]> => {
      const nowIso = new Date().toISOString();
      const { data, error } = await (matchClient as any)
        .from("banners")
        .select("*")
        .eq("active", true)
        .lte("starts_at", nowIso)
        .or(`ends_at.is.null,ends_at.gte.${nowIso}`)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as MatchBanner[];
    },
    staleTime: 5 * 60_000,
  });
}

export function useAllBanners() {
  return useQuery({
    queryKey: [...BANNERS_KEY, "all"],
    queryFn: async (): Promise<MatchBanner[]> => {
      const { data, error } = await (matchClient as any)
        .from("banners")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as MatchBanner[];
    },
  });
}

export function useUpsertBanner() {
  const qc = useQueryClient();
  const { user } = useAuthContext();
  return useMutation({
    mutationFn: async (banner: Partial<MatchBanner> & { id?: string }) => {
      const payload: any = {
        title: banner.title,
        description: banner.description ?? null,
        image_url: banner.image_url ?? null,
        cta_label: banner.cta_label || "Saber mais",
        cta_url: banner.cta_url ?? null,
        starts_at: banner.starts_at,
        ends_at: banner.ends_at ?? null,
        sort_order: banner.sort_order ?? 0,
        active: banner.active ?? true,
      };
      if (banner.id) {
        const { data, error } = await (matchClient as any)
          .from("banners")
          .update(payload)
          .eq("id", banner.id)
          .select()
          .maybeSingle();
        if (error) throw error;
        return data;
      } else {
        payload.created_by = user?.id ?? null;
        const { data, error } = await (matchClient as any)
          .from("banners")
          .insert(payload)
          .select()
          .maybeSingle();
        if (error) throw error;
        return data;
      }
    },
    onSuccess: () => {
      toast.success("Banner salvo");
      qc.invalidateQueries({ queryKey: BANNERS_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar banner"),
  });
}

export function useDeleteBanner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (matchClient as any).from("banners").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Banner removido");
      qc.invalidateQueries({ queryKey: BANNERS_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao remover banner"),
  });
}

// ============================================================================
// Featured companies — destaque (paid, scheduled)
// ============================================================================

const FEATURED_KEY = ["match-featured"] as const;

export interface FeaturedCompany {
  id: string;
  company_id: string;
  starts_at: string;
  ends_at: string | null;
  sort_order: number;
  active: boolean;
  notes: string | null;
}

export interface FeaturedCompanyView extends FeaturedCompany {
  company_name: string;
  company_program: string | null;
  profile_id: string | null;
  industry_name: string | null;
  display_name: string | null;
  featured_image_url: string | null;
}

export function useActiveFeaturedCompanies() {
  return useQuery({
    queryKey: [...FEATURED_KEY, "active"],
    queryFn: async (): Promise<FeaturedCompanyView[]> => {
      const nowIso = new Date().toISOString();
      const { data: featured, error } = await (matchClient as any)
        .from("featured_companies")
        .select("*")
        .eq("active", true)
        .lte("starts_at", nowIso)
        .or(`ends_at.is.null,ends_at.gte.${nowIso}`)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = (featured ?? []) as FeaturedCompany[];
      if (rows.length === 0) return [];

      const companyIds = Array.from(new Set(rows.map((r) => r.company_id)));

      const companies = await fetchMatchCompanyCards(companyIds).catch((): MatchCompanyCard[] => []);
      const compById = new Map(
        companies.map((c) => [c.id, c.trading_name || c.name]),
      );

      // program lookup: era uma query em shared.product_access com colunas
      // que nunca existiram (company_id/product_name) — sempre retornou erro
      // e o mapa ficava vazio. Com a tabela arquivada (Fase 2 TI-390), o
      // código morto sai; o comportamento (mapa vazio) é o mesmo de sempre.
      const programByCompany = new Map<string, string>();

      const { data: profiles } = await (matchClient as any)
        .from("profiles")
        .select("id, company_id, display_name, featured_image_url, industry_id")
        .in("company_id", companyIds);
      const profileByCompany = new Map<string, any>(
        ((profiles ?? []) as any[]).map((p) => [p.company_id, p]),
      );

      const industryIds = Array.from(
        new Set(
          ((profiles ?? []) as any[])
            .map((p) => p.industry_id)
            .filter(Boolean),
        ),
      );
      let industryById = new Map<string, string>();
      if (industryIds.length > 0) {
        const { data: inds } = await (matchClient as any)
          .from("industries")
          .select("id, name")
          .in("id", industryIds);
        industryById = new Map(((inds ?? []) as any[]).map((i) => [i.id, i.name]));
      }

      return rows.map((r) => {
        const prof = profileByCompany.get(r.company_id);
        return {
          ...r,
          company_name: compById.get(r.company_id) ?? "Empresa",
          company_program: programByCompany.get(r.company_id) ?? null,
          profile_id: prof?.id ?? null,
          industry_name: prof?.industry_id ? industryById.get(prof.industry_id) ?? null : null,
          display_name: prof?.display_name ?? null,
          featured_image_url: prof?.featured_image_url ?? null,
        };
      });
    },
    staleTime: 5 * 60_000,
  });
}

export function useAllFeaturedCompanies() {
  return useQuery({
    queryKey: [...FEATURED_KEY, "all"],
    queryFn: async (): Promise<FeaturedCompany[]> => {
      const { data, error } = await (matchClient as any)
        .from("featured_companies")
        .select("*")
        .order("starts_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as FeaturedCompany[];
    },
  });
}

export function useUpsertFeatured() {
  const qc = useQueryClient();
  const { user } = useAuthContext();
  return useMutation({
    mutationFn: async (entry: Partial<FeaturedCompany> & { id?: string }) => {
      const payload: any = {
        company_id: entry.company_id,
        starts_at: entry.starts_at,
        ends_at: entry.ends_at ?? null,
        sort_order: entry.sort_order ?? 0,
        active: entry.active ?? true,
        notes: entry.notes ?? null,
      };
      if (entry.id) {
        const { data, error } = await (matchClient as any)
          .from("featured_companies")
          .update(payload)
          .eq("id", entry.id)
          .select()
          .maybeSingle();
        if (error) throw error;
        return data;
      } else {
        payload.created_by = user?.id ?? null;
        const { data, error } = await (matchClient as any)
          .from("featured_companies")
          .insert(payload)
          .select()
          .maybeSingle();
        if (error) throw error;
        return data;
      }
    },
    onSuccess: () => {
      toast.success("Destaque salvo");
      qc.invalidateQueries({ queryKey: FEATURED_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar destaque"),
  });
}

export function useDeleteFeatured() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (matchClient as any)
        .from("featured_companies")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Destaque removido");
      qc.invalidateQueries({ queryKey: FEATURED_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao remover destaque"),
  });
}

// ============================================================================
// Company recommendations — indicações Match → externos
// ============================================================================

const RECS_KEY = ["match-recommendations"] as const;

export interface CompanyRecommendation {
  id: string;
  from_company_id: string;
  to_company_id: string;
  target_name: string;
  target_contact: string | null;
  note: string | null;
  status: "pending" | "accepted" | "declined";
  created_by: string | null;
  created_at: string;
  responded_at: string | null;
}

export interface RecommendationView extends CompanyRecommendation {
  from_company_name: string;
  to_company_name: string;
}

export function useMyRecommendations(companyIdOverride?: string | null) {
  const { company } = useAuthContext();
  const companyId = companyIdOverride ?? (company?.id ?? null);
  return useQuery({
    enabled: !!companyId,
    queryKey: [...RECS_KEY, companyId],
    queryFn: async (): Promise<{
      received: RecommendationView[];
      sent: RecommendationView[];
    }> => {
      if (!companyId) return { received: [], sent: [] };
      const { data, error } = await (matchClient as any)
        .from("company_recommendations")
        .select("*")
        .or(`from_company_id.eq.${companyId},to_company_id.eq.${companyId}`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as CompanyRecommendation[];

      const companyIds = Array.from(
        new Set(rows.flatMap((r) => [r.from_company_id, r.to_company_id])),
      );
      const companies = await fetchMatchCompanyCards(companyIds).catch((): MatchCompanyCard[] => []);
      const byId = new Map(
        companies.map((c) => [c.id, c.trading_name || c.name]),
      );

      const decorate = (r: CompanyRecommendation): RecommendationView => ({
        ...r,
        from_company_name: byId.get(r.from_company_id) ?? "Empresa",
        to_company_name: byId.get(r.to_company_id) ?? "Empresa",
      });

      return {
        received: rows.filter((r) => r.to_company_id === companyId).map(decorate),
        sent: rows.filter((r) => r.from_company_id === companyId).map(decorate),
      };
    },
  });
}

export interface CreateRecommendationParams {
  toCompanyId: string;
  targetName: string;
  targetContact?: string;
  note?: string;
}

export function useCreateRecommendation() {
  const qc = useQueryClient();
  const { company, user } = useAuthContext();
  return useMutation({
    mutationFn: async (params: CreateRecommendationParams) => {
      if (!company?.id) throw new Error("Empresa não identificada");
      const { data, error } = await (matchClient as any)
        .from("company_recommendations")
        .insert({
          from_company_id: company.id,
          to_company_id: params.toCompanyId,
          target_name: params.targetName,
          target_contact: params.targetContact ?? null,
          note: params.note ?? null,
          created_by: user?.id ?? null,
        })
        .select()
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Indicação enviada");
      qc.invalidateQueries({ queryKey: RECS_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao enviar indicação"),
  });
}

export function useRespondRecommendation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: "accepted" | "declined";
    }) => {
      const { error } = await (matchClient as any)
        .from("company_recommendations")
        .update({ status, responded_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      toast.success(vars.status === "accepted" ? "Indicação aceita" : "Indicação recusada");
      qc.invalidateQueries({ queryKey: RECS_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao responder indicação"),
  });
}
