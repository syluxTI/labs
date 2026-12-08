import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { computeNps } from "@/lib/nps";

/**
 * Returns the 4 hero KPIs for the BRL hub dashboard, each with:
 *  - current value
 *  - delta vs the previous comparable period (30 days for monthly metrics,
 *    7 days for the weekly meetings card)
 *  - an 8-point historical series for sparklines (weekly buckets for monthly
 *    metrics; daily buckets for the weekly meetings card)
 *
 * Counts are computed in-memory from raw rows because Supabase row counts via
 * head/exact tend to ignore filtered selects when columns are also requested.
 */

export interface HubKpi {
  current: number;
  previous: number;
  change: number;
  series: number[];
}

export interface HubDashboardData {
  clientesAtivos: HubKpi;
  /** Empresas distintas com produto ativo, por produto (exclui eventos). */
  empresasPorProduto: { vanguard: number; maestro: number; core: number; match: number };
  assinaturasMaestro: HubKpi;
  nps: HubKpi;
  reunioesSemana: HubKpi & { realized: number; scheduled: number };
}

const WEEKS_FOR_SPARK = 8;
const DAYS_FOR_WEEKLY_SPARK = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * MS_PER_DAY).toISOString();
}

function startOfWeekIso(weeksAgo: number): Date {
  const d = new Date(Date.now() - weeksAgo * 7 * MS_PER_DAY);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Bucket a list of timestamps into 8 weekly counts (oldest → newest). */
function weeklyCumulativeSeries(timestamps: string[], totalNow: number): number[] {
  // Cumulative count of items existing at the end of each of the last 8 weeks.
  const series: number[] = [];
  for (let w = WEEKS_FOR_SPARK - 1; w >= 0; w--) {
    const cutoff = startOfWeekIso(w).getTime();
    const count = timestamps.filter((t) => new Date(t).getTime() <= cutoff).length;
    series.push(count);
  }
  // Final bucket = current total (handles rows missing created_at).
  series[series.length - 1] = totalNow;
  return series;
}

export function useHubDashboard(enabled: boolean) {
  return useQuery<HubDashboardData>({
    queryKey: ["hub-dashboard"],
    enabled,
    queryFn: async () => {
      // 1) Empresas ativas (visão GERAL): empresas distintas com >=1 produto
      //    ATIVO, somando TODOS os produtos EXCETO os de evento (atlas, salus/
      //    pulso). É a base real de clientes ativos cross-produto — sempre >= a
      //    contagem de um produto isolado (cada produto é um subconjunto).
      //    A flag legada companies.is_active NÃO é usada aqui (era centrada no
      //    Vanguard e não representava a base multi-produto).
      const NON_EVENT_PRODUCTS = ["vanguard", "maestro", "core", "match"];

      // Fase 2 TI-390: o entitlement JÁ é por empresa (company_entitlements)
      // — a estatística "empresas com produto ativo" sai direto, sem mapear
      // usuários → empresa.
      const { data: entitlements } = await supabase
        .schema("shared")
        .from("company_entitlements")
        .select("company_id, product")
        .in("status", ["active", "trialing"])
        .in("product", NON_EVENT_PRODUCTS);

      const activeCompanyIds = new Set<string>();
      const byProduct: Record<string, Set<string>> = {
        vanguard: new Set(),
        maestro: new Set(),
        core: new Set(),
        match: new Set(),
      };
      for (const e of entitlements || []) {
        const cid = e.company_id as string;
        activeCompanyIds.add(cid);
        const prod = e.product as string;
        byProduct[prod]?.add(cid);
      }
      const empresasPorProduto = {
        vanguard: byProduct.vanguard.size,
        maestro: byProduct.maestro.size,
        core: byProduct.core.size,
        match: byProduct.match.size,
      };

      // created_at dessas empresas → delta vs. mês anterior + sparkline.
      const { data: companies } = await supabase
        .from("companies")
        .select("id, created_at");
      const activeCreatedAt = (companies || [])
        .filter((c) => activeCompanyIds.has(c.id as string))
        .map((c) => c.created_at as string | null)
        .filter((s): s is string => !!s);

      const totalActive = activeCompanyIds.size;
      const thirtyDaysAgo = isoDaysAgo(30);
      const activePrevious = activeCreatedAt.filter((t) => t < thirtyDaysAgo).length;

      const clientesAtivos: HubKpi = {
        current: totalActive,
        previous: activePrevious,
        change: totalActive - activePrevious,
        series: weeklyCumulativeSeries(activeCreatedAt, totalActive),
      };

      // 2) Assinaturas Maestro: paid users with an active subscription.
      const { data: paid } = await maestroClient
        .from("paid_subscriptions")
        .select("user_id, granted_at");
      const grantedAt = (paid || [])
        .map((p) => p.granted_at as string | null)
        .filter((s): s is string => !!s);

      const totalMaestro = (paid || []).length;
      const maestroPrevious = grantedAt.filter((t) => t < thirtyDaysAgo).length;
      const assinaturasMaestro: HubKpi = {
        current: totalMaestro,
        previous: maestroPrevious,
        change: totalMaestro - maestroPrevious,
        series: weeklyCumulativeSeries(grantedAt, totalMaestro),
      };

      // 3) NPS: program_indication from nps_surveys.
      //    Current = last 30 days; previous = the 30 days before that.
      const sixtyDaysAgo = isoDaysAgo(60);
      const { data: npsRows } = await supabase
        .schema("vanguard")
        .from("nps_surveys" as never)
        .select("program_indication, created_at" as never)
        .gte("created_at" as never, sixtyDaysAgo);

      type NpsRow = { program_indication: number | null; created_at: string };
      const npsList = (npsRows as unknown as NpsRow[] | null) || [];

      const npsScore = (scores: number[]): number => computeNps(scores) ?? 0;

      const recentScores = npsList
        .filter((r) => r.created_at >= thirtyDaysAgo && r.program_indication !== null)
        .map((r) => Number(r.program_indication));
      const olderScores = npsList
        .filter((r) => r.created_at < thirtyDaysAgo && r.program_indication !== null)
        .map((r) => Number(r.program_indication));
      const currentNps = npsScore(recentScores);
      const previousNps = npsScore(olderScores);

      // Sparkline: 8 weekly rolling-NPS buckets over the last 56 days.
      const npsSeries: number[] = [];
      for (let w = WEEKS_FOR_SPARK - 1; w >= 0; w--) {
        const end = startOfWeekIso(w).getTime();
        const start = startOfWeekIso(w + 4).getTime(); // 4-week rolling window
        const bucket = npsList
          .filter(
            (r) =>
              r.program_indication !== null &&
              new Date(r.created_at).getTime() <= end &&
              new Date(r.created_at).getTime() >= start,
          )
          .map((r) => Number(r.program_indication));
        npsSeries.push(npsScore(bucket));
      }

      const nps: HubKpi = {
        current: currentNps,
        previous: previousNps,
        change: currentNps - previousNps,
        series: npsSeries,
      };

      // 4) Reuniões esta semana: consulting_sessions in the last 7 days.
      const sevenDaysAgo = isoDaysAgo(7);
      const fourteenDaysAgo = isoDaysAgo(14);
      const { data: sessions } = await supabase
        .from("consulting_sessions")
        .select("id, session_date, status")
        .gte("session_date", fourteenDaysAgo.slice(0, 10));

      type SessionRow = { id: string; session_date: string; status: string | null };
      const sessionList = (sessions as SessionRow[] | null) || [];
      const currentWeekSessions = sessionList.filter((s) => s.session_date >= sevenDaysAgo.slice(0, 10));
      const previousWeekSessions = sessionList.filter(
        (s) => s.session_date < sevenDaysAgo.slice(0, 10) && s.session_date >= fourteenDaysAgo.slice(0, 10),
      );
      const realized = currentWeekSessions.filter((s) => s.status === "completed").length;
      const scheduled = currentWeekSessions.length;

      // Daily sparkline for the last 7 days.
      const meetingSeries: number[] = [];
      for (let d = DAYS_FOR_WEEKLY_SPARK - 1; d >= 0; d--) {
        const dayStart = new Date(Date.now() - d * MS_PER_DAY);
        dayStart.setHours(0, 0, 0, 0);
        const dayKey = dayStart.toISOString().slice(0, 10);
        meetingSeries.push(sessionList.filter((s) => s.session_date === dayKey).length);
      }

      const reunioesSemana: HubKpi & { realized: number; scheduled: number } = {
        current: scheduled,
        previous: previousWeekSessions.length,
        change: scheduled - previousWeekSessions.length,
        series: meetingSeries,
        realized,
        scheduled,
      };

      return {
        clientesAtivos,
        empresasPorProduto,
        assinaturasMaestro,
        nps,
        reunioesSemana,
      };
    },
  });
}
