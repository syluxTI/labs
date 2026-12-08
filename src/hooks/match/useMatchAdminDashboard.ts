import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { matchClient } from "@/integrations/supabase/match-client";

// Dashboard admin do BRL Match — uma query agregadora pra alimentar:
// - 3 rankings (top 4) filtrados por período: matches enviados, indicações
//   convertidas, vendas confirmadas.
// - 3 séries temporais com janelas fixas (matches 3d, ref 30d, deals 30d).
// - Composição da plataforma (vanguard/iron/external + meta de Clientes Produtos).

export interface DashboardRange {
  startISO: string;
  endISO: string;
  label: string;
}

export interface RankingRow {
  company_id: string;
  company_name: string;
  metric: number;
  /** Pra exibição: avatar com iniciais ou logo URL. */
  initials: string;
}

export interface TimeSeriesPoint {
  date: string; // ISO date (YYYY-MM-DD)
  value: number;
}

export interface PlatformComposition {
  vanguard: number;
  iron: number;
  external: number;
  total: number;
}

export interface DashboardData {
  rankingMatches: RankingRow[];
  rankingReferrals: RankingRow[];
  rankingDeals: RankingRow[];
  matchesSeries: TimeSeriesPoint[];
  matchesTotal3d: number;
  matchesToday: number;
  referralsSeries: TimeSeriesPoint[];
  referralsTotal30d: number;
  referralsConverted30d: number;
  referralsPrevPeriodTotal: number;
  dealsSeries: TimeSeriesPoint[];
  dealsTotalAllCents: number;
  dealsThisWeekCents: number;
  composition: PlatformComposition;
  externalGoal: number;
}

function initialsOf(name: string | null | undefined): string {
  if (!name) return "??";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "??";
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function useMatchAdminDashboard(range: DashboardRange) {
  return useQuery({
    queryKey: ["match-admin-dashboard", range.startISO, range.endISO],
    queryFn: async (): Promise<DashboardData> => {
      const startISO = range.startISO;
      const endISO = range.endISO;

      const now = new Date();
      const threeDaysAgo = new Date(now);
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
      const thirtyDaysAgo = new Date(now);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const sixtyDaysAgo = new Date(now);
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);
      const oneWeekAgo = new Date(now);
      oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

      // 1) Matches do período pra rank + matches dos últimos 3d pra série
      const [interestsRange, interests3d] = await Promise.all([
        (matchClient as any)
          .from("interests")
          .select("from_company_id, created_at")
          .gte("created_at", startISO)
          .lte("created_at", endISO),
        (matchClient as any)
          .from("interests")
          .select("created_at")
          .gte("created_at", threeDaysAgo.toISOString()),
      ]);

      // 2) Referrals do período (rank) + 30d/60d/série
      const [referralsRange, referrals30d, referralsPrev30d] = await Promise.all([
        (matchClient as any)
          .from("referrals")
          .select("referrer_user_id, status")
          .gte("created_at", startISO)
          .lte("created_at", endISO)
          .eq("status", "joined"),
        (matchClient as any)
          .from("referrals")
          .select("created_at, status")
          .gte("created_at", thirtyDaysAgo.toISOString()),
        (matchClient as any)
          .from("referrals")
          .select("id", { count: "exact", head: true })
          .gte("created_at", sixtyDaysAgo.toISOString())
          .lt("created_at", thirtyDaysAgo.toISOString()),
      ]);

      // 3) Deals: range pro rank + 30d série + total + esta semana
      const [dealsRange, deals30d, dealsAll, dealsWeek] = await Promise.all([
        (matchClient as any)
          .from("deals")
          .select("from_company_id, amount_cents")
          .gte("closed_at", startISO)
          .lte("closed_at", endISO),
        (matchClient as any)
          .from("deals")
          .select("closed_at, amount_cents")
          .gte("closed_at", thirtyDaysAgo.toISOString()),
        (matchClient as any)
          .from("deals")
          .select("amount_cents.sum()"),
        (matchClient as any)
          .from("deals")
          .select("amount_cents.sum()")
          .gte("closed_at", oneWeekAgo.toISOString()),
      ]);

      // 4) Composição da plataforma
      const { data: profiles } = await (matchClient as any)
        .from("profiles")
        .select("program");

      // ── Agregação dos rankings (top 4 cada) ────────────────────────────────
      // Coleta todos os company_ids únicos pra fazer 1 JOIN com shared.companies
      const matchesByCompany = new Map<string, number>();
      for (const r of (interestsRange.data ?? []) as { from_company_id: string }[]) {
        matchesByCompany.set(r.from_company_id, (matchesByCompany.get(r.from_company_id) ?? 0) + 1);
      }

      // Pra referrals precisamos do company_id do referrer user
      const referrerIds = Array.from(
        new Set(((referralsRange.data ?? []) as { referrer_user_id: string }[]).map((r) => r.referrer_user_id)),
      );
      const referrerCompanyMap = new Map<string, string>();
      if (referrerIds.length > 0) {
        // Pertença (Fase 3 TI-390): primeira empresa de cada referrer.
        const { data: ucs } = await supabase
          .schema("shared")
          .from("users_companies")
          .select("user_id, company_id, granted_at")
          .in("user_id", referrerIds)
          .order("granted_at", { ascending: true });
        for (const p of (ucs ?? []) as { user_id: string; company_id: string }[]) {
          if (!referrerCompanyMap.has(p.user_id)) referrerCompanyMap.set(p.user_id, p.company_id);
        }
      }
      const referralsByCompany = new Map<string, number>();
      for (const r of (referralsRange.data ?? []) as { referrer_user_id: string }[]) {
        const cid = referrerCompanyMap.get(r.referrer_user_id);
        if (cid) referralsByCompany.set(cid, (referralsByCompany.get(cid) ?? 0) + 1);
      }

      const dealsByCompany = new Map<string, number>();
      for (const d of (dealsRange.data ?? []) as { from_company_id: string; amount_cents: number }[]) {
        dealsByCompany.set(
          d.from_company_id,
          (dealsByCompany.get(d.from_company_id) ?? 0) + Number(d.amount_cents ?? 0),
        );
      }

      const allCompanyIds = Array.from(
        new Set([
          ...matchesByCompany.keys(),
          ...referralsByCompany.keys(),
          ...dealsByCompany.keys(),
        ]),
      );
      const companyNameMap = new Map<string, string>();
      if (allCompanyIds.length > 0) {
        const { data: companies } = await supabase
          .schema("shared")
          .from("companies")
          .select("id, name, trading_name")
          .in("id", allCompanyIds);
        for (const c of (companies ?? []) as { id: string; name: string | null; trading_name: string | null }[]) {
          companyNameMap.set(c.id, c.trading_name || c.name || "(sem nome)");
        }
      }

      const toRanking = (map: Map<string, number>): RankingRow[] =>
        Array.from(map.entries())
          .map(([cid, metric]) => {
            const name = companyNameMap.get(cid) ?? "(empresa)";
            return { company_id: cid, company_name: name, metric, initials: initialsOf(name) };
          })
          .sort((a, b) => b.metric - a.metric)
          .slice(0, 4);

      const rankingMatches = toRanking(matchesByCompany);
      const rankingReferrals = toRanking(referralsByCompany);
      const rankingDeals = toRanking(dealsByCompany);

      // ── Séries temporais ─────────────────────────────────────────────────
      const bucketByDay = (rows: { created_at?: string; closed_at?: string }[], days: number): TimeSeriesPoint[] => {
        const buckets = new Map<string, number>();
        for (let i = days - 1; i >= 0; i--) {
          const d = new Date(now);
          d.setDate(d.getDate() - i);
          buckets.set(isoDate(d), 0);
        }
        for (const r of rows) {
          const ts = r.created_at ?? r.closed_at;
          if (!ts) continue;
          const k = isoDate(new Date(ts));
          if (buckets.has(k)) buckets.set(k, (buckets.get(k) ?? 0) + 1);
        }
        return Array.from(buckets.entries()).map(([date, value]) => ({ date, value }));
      };

      const bucketSumByDay = (rows: { closed_at: string; amount_cents: number }[], days: number): TimeSeriesPoint[] => {
        const buckets = new Map<string, number>();
        for (let i = days - 1; i >= 0; i--) {
          const d = new Date(now);
          d.setDate(d.getDate() - i);
          buckets.set(isoDate(d), 0);
        }
        for (const r of rows) {
          const k = isoDate(new Date(r.closed_at));
          if (buckets.has(k)) buckets.set(k, (buckets.get(k) ?? 0) + Number(r.amount_cents ?? 0));
        }
        return Array.from(buckets.entries()).map(([date, value]) => ({ date, value }));
      };

      const matchesSeries = bucketByDay((interests3d.data ?? []) as { created_at: string }[], 3);
      const matchesTotal3d = matchesSeries.reduce((s, p) => s + p.value, 0);
      const todayKey = isoDate(now);
      const matchesToday = matchesSeries.find((p) => p.date === todayKey)?.value ?? 0;

      const referralsSeries = bucketByDay((referrals30d.data ?? []) as { created_at: string }[], 30);
      const referralsTotal30d = (referrals30d.data ?? []).length;
      const referralsConverted30d = ((referrals30d.data ?? []) as { status: string }[]).filter(
        (r) => r.status === "joined",
      ).length;
      const referralsPrevPeriodTotal = (referralsPrev30d as { count?: number }).count ?? 0;

      const dealsSeries = bucketSumByDay(
        (deals30d.data ?? []) as { closed_at: string; amount_cents: number }[],
        30,
      );
      const dealsTotalAllCents = Number(
        (dealsAll.data?.[0] as { sum?: number } | undefined)?.sum ?? 0,
      );
      const dealsThisWeekCents = Number(
        (dealsWeek.data?.[0] as { sum?: number } | undefined)?.sum ?? 0,
      );

      // ── Composição ───────────────────────────────────────────────────────
      const comp: PlatformComposition = { vanguard: 0, iron: 0, external: 0, total: 0 };
      for (const p of (profiles ?? []) as { program: string | null }[]) {
        if (p.program === "vanguard") comp.vanguard++;
        else if (p.program === "iron") comp.iron++;
        else if (p.program === "external") comp.external++;
      }
      comp.total = comp.vanguard + comp.iron + comp.external;

      return {
        rankingMatches,
        rankingReferrals,
        rankingDeals,
        matchesSeries,
        matchesTotal3d,
        matchesToday,
        referralsSeries,
        referralsTotal30d,
        referralsConverted30d,
        referralsPrevPeriodTotal,
        dealsSeries,
        dealsTotalAllCents,
        dealsThisWeekCents,
        composition: comp,
        externalGoal: 80,
      };
    },
    staleTime: 30_000,
  });
}
