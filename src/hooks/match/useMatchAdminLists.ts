import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { matchClient } from "@/integrations/supabase/match-client";
import type { MatchInterestStatus } from "@/components/match/types";

const REFERRALS_KEY = ["match-admin-referrals"] as const;
const INTERESTS_KEY = ["match-admin-interests"] as const;

export interface ReferralRow {
  id: string;
  referrer_user_id: string;
  referrer_name: string | null;
  referral_code: string;
  invited_email: string | null;
  invited_user_id: string | null;
  invited_name: string | null;
  status: "pending" | "joined";
  created_at: string;
  joined_at: string | null;
}

/**
 * Admin lê todas as referrals (sem o gate de "referrer_user_id = auth.uid()"
 * — a policy "Staff can manage referrals" passa). Enriquece com nomes dos
 * dois users via shared.profiles.
 */
export function useReferralsList() {
  return useQuery({
    queryKey: REFERRALS_KEY,
    queryFn: async (): Promise<ReferralRow[]> => {
      const { data: rows, error } = await (matchClient as any)
        .from("referrals")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const list = (rows ?? []) as Array<{
        id: string;
        referrer_user_id: string;
        referral_code: string;
        invited_email: string | null;
        invited_user_id: string | null;
        status: "pending" | "joined";
        created_at: string;
        joined_at: string | null;
      }>;
      if (list.length === 0) return [];

      const userIds = Array.from(
        new Set([
          ...list.map((r) => r.referrer_user_id),
          ...list.map((r) => r.invited_user_id).filter((id): id is string => !!id),
        ]),
      );
      const { data: profs } = await supabase
        .schema("shared")
        .from("profiles")
        .select("id, full_name, email")
        .in("id", userIds);
      const nameById = new Map(
        ((profs ?? []) as Array<{ id: string; full_name: string | null; email: string | null }>)
          .map((p) => [p.id, p.full_name || p.email]),
      );

      return list.map((r) => ({
        id: r.id,
        referrer_user_id: r.referrer_user_id,
        referrer_name: nameById.get(r.referrer_user_id) ?? null,
        referral_code: r.referral_code,
        invited_email: r.invited_email,
        invited_user_id: r.invited_user_id,
        invited_name: r.invited_user_id ? nameById.get(r.invited_user_id) ?? null : null,
        status: r.status,
        created_at: r.created_at,
        joined_at: r.joined_at,
      }));
    },
  });
}

export interface MatchRow {
  id: string;
  from_company_id: string;
  from_company_name: string | null;
  to_company_id: string;
  to_company_name: string | null;
  listing_id: string | null;
  listing_name: string | null;
  status: MatchInterestStatus;
  created_at: string;
  mutual_at: string | null;
}

/**
 * Admin lista todos os interests com nomes das duas empresas (via
 * shared.companies) e nome do produto (se listing_id preenchido).
 */
export function useAdminMatchesList() {
  return useQuery({
    queryKey: INTERESTS_KEY,
    queryFn: async (): Promise<MatchRow[]> => {
      const { data: rows, error } = await (matchClient as any)
        .from("interests")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const list = (rows ?? []) as Array<{
        id: string;
        from_company_id: string;
        to_company_id: string;
        listing_id: string | null;
        status: MatchInterestStatus;
        created_at: string;
        mutual_at: string | null;
      }>;
      if (list.length === 0) return [];

      const companyIds = Array.from(
        new Set([...list.map((r) => r.from_company_id), ...list.map((r) => r.to_company_id)]),
      );
      const listingIds = Array.from(
        new Set(list.map((r) => r.listing_id).filter((id): id is string => !!id)),
      );

      const [companiesRes, listingsRes] = await Promise.all([
        supabase
          .schema("shared")
          .from("companies")
          .select("id, name, trading_name")
          .in("id", companyIds),
        listingIds.length > 0
          ? (matchClient as any).from("profile_products").select("id, name").in("id", listingIds)
          : Promise.resolve({ data: [] }),
      ]);
      const companyName = new Map(
        ((companiesRes.data ?? []) as Array<{
          id: string;
          name: string | null;
          trading_name: string | null;
        }>).map((c) => [c.id, c.trading_name || c.name]),
      );
      const listingName = new Map(
        ((listingsRes.data ?? []) as Array<{ id: string; name: string }>).map((l) => [
          l.id,
          l.name,
        ]),
      );

      return list.map((r) => ({
        id: r.id,
        from_company_id: r.from_company_id,
        from_company_name: companyName.get(r.from_company_id) ?? null,
        to_company_id: r.to_company_id,
        to_company_name: companyName.get(r.to_company_id) ?? null,
        listing_id: r.listing_id,
        listing_name: r.listing_id ? listingName.get(r.listing_id) ?? null : null,
        status: r.status,
        created_at: r.created_at,
        mutual_at: r.mutual_at,
      }));
    },
  });
}

/**
 * Atualiza o status do interest (admin). RLS "Staff can update interests"
 * já permite is_internal_staff. UPDATE em match.interests passa pelo
 * trigger detect_mutual_match? Não — esse trigger é AFTER INSERT only.
 */
export function useUpdateMatchStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { id: string; status: MatchInterestStatus }) => {
      const { error } = await (matchClient as any)
        .from("interests")
        .update({ status: params.status })
        .eq("id", params.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Status atualizado");
      qc.invalidateQueries({ queryKey: INTERESTS_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao atualizar status"),
  });
}
