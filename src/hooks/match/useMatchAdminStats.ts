import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { matchClient } from "@/integrations/supabase/match-client";

const STATS_KEY = ["match-admin-stats"] as const;

export interface MatchAdminStats {
  /** Membros com acesso Match ativo (revoked_at IS NULL). */
  activeMembers: number;
  /** Clientes Produtos pagantes ativos. Meta fixa do programa = 80. */
  externalPaidActive: number;
  externalPaidGoal: number;
  /** Users com row em product_access[product='match'] mas revoked_at preenchido. */
  pending: number;
  /** Indicações totais + quantas converteram (status='joined'). */
  referralsTotal: number;
  referralsConverted: number;
  /** Matches criados no mês corrente (interests.created_at). */
  matchesThisMonth: number;
}

const EXTERNAL_PAID_GOAL = 80;

/**
 * Carrega as 5 métricas do painel admin Match em paralelo. Counts via
 * count: 'exact' head: true pra não trafegar rows. Tudo lido como service
 * role (admin gate é frontend; staff em geral consegue ler shared.product_access).
 */
export function useMatchAdminStats() {
  return useQuery({
    queryKey: STATS_KEY,
    queryFn: async (): Promise<MatchAdminStats> => {
      // Início do mês corrente em ISO pra filtro de "matches no mês".
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

      // 1. Membros ativos: rows em product_access[product='match'] sem revoke
      const [
        activeRes,
        pendingRes,
        referralsTotalRes,
        referralsConvertedRes,
        matchesMonthRes,
      ] = await Promise.all([
        supabase
          .schema("shared")
          .from("company_entitlements")
          .select("company_id", { count: "exact", head: true })
          .eq("product", "match")
          .in("status", ["active", "trialing"]),
        supabase
          .schema("shared")
          .from("company_entitlements")
          .select("company_id", { count: "exact", head: true })
          .eq("product", "match")
          .in("status", ["revoked", "expired"]),
        (matchClient as any)
          .from("referrals")
          .select("id", { count: "exact", head: true }),
        (matchClient as any)
          .from("referrals")
          .select("id", { count: "exact", head: true })
          .eq("status", "joined"),
        (matchClient as any)
          .from("interests")
          .select("id", { count: "exact", head: true })
          .gte("created_at", monthStart),
      ]);

      // 2. Clientes Produtos pagantes: EMPRESAS com Match ativo cujo
      // match.profiles.program = 'external' (Fase 2 TI-390: o entitlement já
      // é por empresa — sem passar por usuários).
      const { data: activeRows } = await supabase
        .schema("shared")
        .from("company_entitlements")
        .select("company_id")
        .eq("product", "match")
        .in("status", ["active", "trialing"]);
      let externalPaidActive = 0;
      {
        const activeCompanyIds = Array.from(
          new Set(
            ((activeRows ?? []) as Array<{ company_id: string }>).map((r) => r.company_id),
          ),
        );
        if (activeCompanyIds.length > 0) {
          const { count } = await (matchClient as any)
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("program", "external")
            .in("company_id", activeCompanyIds);
          externalPaidActive = count ?? 0;
        }
      }

      return {
        activeMembers: activeRes.count ?? 0,
        externalPaidActive,
        externalPaidGoal: EXTERNAL_PAID_GOAL,
        pending: pendingRes.count ?? 0,
        referralsTotal: referralsTotalRes.count ?? 0,
        referralsConverted: referralsConvertedRes.count ?? 0,
        matchesThisMonth: matchesMonthRes.count ?? 0,
      };
    },
  });
}
