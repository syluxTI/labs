import { useQuery } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import { summarizeProgress, type PlanActionProgress } from "@/hooks/core/usePlanProgress";
import { computeNpsScore, type NpsResponse } from "@/hooks/core/useNps";
import type { KpiMeasurement } from "@/hooks/core/useKpiMeasurements";
import {
  PLANO_EXECUCAO_WEEKS,
  type CicloMaturidade,
  type Fase,
  type Pilar,
} from "@/lib/core-methodology";

// `cs_user_id` foi adicionado em engagements pela migration 20260522120000,
// mas o types.ts gerado ainda não reflete — cast como em useCoreEmpresas.
type EngagementRow = CoreDatabase["core"]["Tables"]["engagements"]["Row"] & {
  cs_user_id?: string | null;
};
type CycleRow = CoreDatabase["core"]["Tables"]["cycles"]["Row"];

/** Motivos pelos quais um cliente entra no painel de risco. */
export type AlertKind =
  | "blocked"
  | "critical_kpi"
  | "low_nps"
  | "behind_schedule"
  | "stalled";

export interface ClientMetrics {
  engagement_id: string;
  company_id: string;
  company_name: string | null;
  company_logo_url: string | null;
  company_segment: string | null;
  owner_name: string | null;
  owner_email: string | null;
  /** Status do engagement: onboarding | active | completed. */
  status: string;
  cs_user_id: string | null;
  cs_name: string | null;
  cycle: CycleRow | null;
  current_fase: Fase | null;
  cycle_number: number | null;
  ciclo_maturidade: CicloMaturidade | null;
  pilar_principal: Pilar | null;
  // Execução do plano (16 semanas)
  plan_total: number;
  plan_done: number;
  plan_blocked: number;
  /** Ações canceladas — fora do escopo do plano (não contam na execução). */
  plan_cancelled: number;
  /** 0..1 — done / (total − cancelled). */
  execution_rate: number;
  /** Semana X de 16 — maior week_number concluído; null se sem plano. */
  current_week: number | null;
  // KPIs (medição mais recente por kpi_name)
  kpi_on_track: number;
  kpi_attention: number;
  kpi_critical: number;
  // NPS
  /** (promotores − detratores) / (promotores + detratores); null sem respostas. */
  nps_score: number | null;
  nps_count: number;
  nps_promoters: number;
  nps_detractors: number;
  // Reuniões
  next_meeting_at: string | null;
  next_meeting_url: string | null;
  last_meeting_at: string | null;
  /** Sinais de atenção acumulados. */
  alerts: AlertKind[];
}

/** Ponto semanal da série temporal do portfólio. */
export interface WeekBucket {
  /** Fim da semana (ISO, fim do dia). */
  weekEnd: string;
  active: number;
  onboarding: number;
  completed: number;
  /** 0..1; null quando não há ações de plano. */
  executionRate: number | null;
  /** NPS (fórmula em src/lib/nps.ts); null quando não há respostas até a semana. */
  nps: number | null;
}

export interface CorePortfolio {
  clients: ClientMetrics[];
  /** CSs responsáveis presentes na carteira — alimenta o filtro. */
  csOptions: { id: string; name: string }[];
  /** Série semanal reconstruída dos timestamps (mais antigo → recente). */
  trends: WeekBucket[];
}

const STALE_DAYS = 14;
/** Quantas semanas de série reconstruir (cobre janelas de 7/30/90 dias). */
export const TREND_WEEKS = 13;

type TrendEngagement = {
  created_at: string | null;
  started_at: string | null;
  completed_at: string | null;
};
type TrendPlanRow = { status: string; completed_at: string | null };
type TrendNpsRow = { score: number; created_at: string };

const ms = (iso: string | null): number | null => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
};

/**
 * Reconstrói a série semanal do portfólio a partir de timestamps brutos —
 * pura/determinística (recebe os limites de semana já calculados), portanto
 * testável sem mockar o relógio. Não há tabela de snapshot; cada ponto é
 * recomputado "como estava" no fim daquela semana.
 */
export function buildPortfolioTrends(
  engagements: TrendEngagement[],
  planRows: TrendPlanRow[],
  npsRows: TrendNpsRow[],
  weekEndsIso: string[],
): WeekBucket[] {
  // Canceladas fora do denominador — alinha com summarizeProgress.
  const planTotal = planRows.filter((r) => r.status !== "cancelled").length;
  return weekEndsIso.map((weekEnd) => {
    const w = new Date(weekEnd).getTime();

    let active = 0;
    let onboarding = 0;
    let completed = 0;
    for (const e of engagements) {
      const created = ms(e.created_at);
      const started = ms(e.started_at);
      const done = ms(e.completed_at);
      if (created !== null && created > w) continue; // ainda não existia
      if (done !== null && done <= w) {
        completed += 1;
      } else if (started !== null && started <= w) {
        active += 1;
      } else {
        onboarding += 1;
      }
    }

    const doneByW = planRows.filter((r) => {
      if (r.status !== "done") return false;
      const c = ms(r.completed_at);
      return c !== null && c <= w;
    }).length;
    const executionRate = planTotal > 0 ? doneByW / planTotal : null;

    const npsUpToW = npsRows.filter((r) => {
      const c = ms(r.created_at);
      return c !== null && c <= w;
    });
    const nps = npsUpToW.length > 0 ? computeNpsScore(npsUpToW) : null;

    return { weekEnd, active, onboarding, completed, executionRate, nps };
  });
}

/** Gera os `count` fins de semana (fim do dia), do mais antigo ao `nowMs`. */
function weekEndsBackFrom(nowMs: number, count: number): string[] {
  const day = 24 * 60 * 60 * 1000;
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    out.push(new Date(nowMs - i * 7 * day).toISOString());
  }
  return out;
}

/**
 * Agrega o portfólio CORE inteiro para o dashboard do staff. Staff vê todos
 * os engagements (RLS); dono/líder veriam só os seus, mas esse hook só é
 * consumido pela visão de staff.
 *
 * Segue o padrão de batch de useCoreCarteira/useCoreEmpresas: uma query por
 * tabela com `.in(...)`, sem N+1. As agregações de KPI/plano/NPS são feitas
 * em memória a partir das linhas dos ciclos ativos.
 */
export function useCorePortfolio() {
  const { user } = useAuthContext();

  return useQuery({
    queryKey: ["core", "portfolio", user?.id] as const,
    queryFn: async (): Promise<CorePortfolio> => {
      const empty: CorePortfolio = { clients: [], csOptions: [], trends: [] };
      if (!user) return empty;

      // 1) Engagements visíveis + ciclos
      const { data: engData, error: engErr } = await coreClient
        .from("engagements")
        .select("*")
        .order("created_at", { ascending: false });
      if (engErr) throw engErr;
      const engagements = (engData ?? []) as EngagementRow[];
      if (engagements.length === 0) return empty;

      const engagementIds = engagements.map((e) => e.id);
      const { data: cyclesData, error: cycErr } = await coreClient
        .from("cycles")
        .select("*")
        .in("engagement_id", engagementIds)
        .order("cycle_number", { ascending: false });
      if (cycErr) throw cycErr;
      const cycles = (cyclesData ?? []) as CycleRow[];

      // Ciclo mais recente por engagement (já ordenado desc)
      const cycleByEngagement = new Map<string, CycleRow>();
      for (const c of cycles) {
        if (!cycleByEngagement.has(c.engagement_id)) {
          cycleByEngagement.set(c.engagement_id, c);
        }
      }

      // 2) Enriquecimento: companies + profiles (dono + CS)
      const companyIds = Array.from(new Set(engagements.map((e) => e.company_id)));
      const userIds = new Set<string>();
      for (const e of engagements) {
        userIds.add(e.owner_user_id);
        if (e.cs_user_id) userIds.add(e.cs_user_id);
      }
      for (const c of cycles) {
        if (c.cs_user_id) userIds.add(c.cs_user_id);
      }
      const [companiesRes, profilesRes] = await Promise.all([
        supabase
          .from("companies")
          .select("id, name, segment, logo_url")
          .in("id", companyIds),
        userIds.size > 0
          ? supabase
              .from("profiles")
              .select("id, full_name, email")
              .in("id", Array.from(userIds))
          : Promise.resolve({ data: [] as Array<{ id: string; full_name: string | null; email: string | null }> }),
      ]);
      const companyById = new Map(
        (companiesRes.data ?? []).map(
          (c) =>
            [c.id, { name: c.name, segment: c.segment ?? null, logo_url: c.logo_url ?? null }] as const,
        ),
      );
      const profileById = new Map(
        (profilesRes.data ?? []).map(
          (p) => [p.id, { name: p.full_name ?? null, email: p.email ?? null }] as const,
        ),
      );

      // 3) Agregáveis por ciclo ativo (plano / KPI / NPS)
      const activeCycleIds = Array.from(cycleByEngagement.values()).map((c) => c.id);
      const [planRes, kpiRes, npsRes] = await Promise.all([
        activeCycleIds.length > 0
          ? coreClient.from("plan_action_progress").select("*").in("cycle_id", activeCycleIds)
          : Promise.resolve({ data: [] as PlanActionProgress[] }),
        activeCycleIds.length > 0
          ? coreClient
              .from("kpi_measurements")
              .select("*")
              .in("cycle_id", activeCycleIds)
              .order("measured_at", { ascending: false })
          : Promise.resolve({ data: [] as KpiMeasurement[] }),
        activeCycleIds.length > 0
          ? coreClient.from("nps_responses").select("*").in("cycle_id", activeCycleIds)
          : Promise.resolve({ data: [] as NpsResponse[] }),
      ]);

      const planByCycle = new Map<string, PlanActionProgress[]>();
      for (const row of (planRes.data ?? []) as PlanActionProgress[]) {
        const arr = planByCycle.get(row.cycle_id) ?? [];
        arr.push(row);
        planByCycle.set(row.cycle_id, arr);
      }
      // KPI: por ciclo, mantém a medição mais recente por kpi_name (já ordenado desc)
      const kpiByCycle = new Map<string, Map<string, KpiMeasurement>>();
      for (const m of (kpiRes.data ?? []) as KpiMeasurement[]) {
        const latest = kpiByCycle.get(m.cycle_id) ?? new Map<string, KpiMeasurement>();
        if (!latest.has(m.kpi_name)) latest.set(m.kpi_name, m);
        kpiByCycle.set(m.cycle_id, latest);
      }
      const npsByCycle = new Map<string, NpsResponse[]>();
      for (const r of (npsRes.data ?? []) as NpsResponse[]) {
        const arr = npsByCycle.get(r.cycle_id) ?? [];
        arr.push(r);
        npsByCycle.set(r.cycle_id, arr);
      }

      // 4) Reuniões: próxima (>= hoje) e última (< hoje) por engagement
      const today = new Date().toISOString().slice(0, 10);
      const [nextRes, lastRes] = await Promise.all([
        coreClient
          .from("meetings")
          .select("engagement_id, session_date, start_time, meeting_url")
          .in("engagement_id", engagementIds)
          .gte("session_date", today)
          .in("status", ["scheduled", "confirmed"])
          .order("session_date", { ascending: true })
          .order("start_time", { ascending: true }),
        coreClient
          .from("meetings")
          .select("engagement_id, session_date, start_time")
          .in("engagement_id", engagementIds)
          .lt("session_date", today)
          .order("session_date", { ascending: false })
          .order("start_time", { ascending: false }),
      ]);
      const nextByEngagement = new Map<string, { at: string; url: string | null }>();
      for (const m of (nextRes.data ?? []) as Array<{
        engagement_id: string;
        session_date: string;
        start_time: string;
        meeting_url: string | null;
      }>) {
        if (!nextByEngagement.has(m.engagement_id)) {
          nextByEngagement.set(m.engagement_id, {
            at: `${m.session_date}T${m.start_time}`,
            url: m.meeting_url ?? null,
          });
        }
      }
      const lastByEngagement = new Map<string, string>();
      for (const m of (lastRes.data ?? []) as Array<{
        engagement_id: string;
        session_date: string;
        start_time: string;
      }>) {
        if (!lastByEngagement.has(m.engagement_id)) {
          lastByEngagement.set(m.engagement_id, `${m.session_date}T${m.start_time}`);
        }
      }

      const todayMs = Date.now();

      // 5) Montar métricas por cliente (um por engagement)
      const clients: ClientMetrics[] = engagements.map((e) => {
        const cycle = cycleByEngagement.get(e.id) ?? null;
        const company = companyById.get(e.company_id);
        const csId = e.cs_user_id ?? cycle?.cs_user_id ?? null;
        const cs = csId ? profileById.get(csId) : undefined;
        const owner = profileById.get(e.owner_user_id);

        // Plano
        const planRows = cycle ? planByCycle.get(cycle.id) ?? [] : [];
        const planSummary = summarizeProgress(planRows);
        const doneWeeks = planRows
          .filter((r) => r.status === "done")
          .map((r) => r.week_number);
        const currentWeek =
          planRows.length > 0
            ? Math.min(doneWeeks.length > 0 ? Math.max(...doneWeeks) : 0, PLANO_EXECUCAO_WEEKS)
            : null;

        // KPIs
        const kpiLatest = cycle ? kpiByCycle.get(cycle.id) : undefined;
        let onTrack = 0;
        let attention = 0;
        let critical = 0;
        if (kpiLatest) {
          for (const m of kpiLatest.values()) {
            if (m.status === "critical") critical += 1;
            else if (m.status === "attention") attention += 1;
            else onTrack += 1;
          }
        }

        // NPS
        const npsRows = cycle ? npsByCycle.get(cycle.id) ?? [] : [];
        const npsScore = computeNpsScore(npsRows);
        const npsPromoters = npsRows.filter((r) => r.score >= 9).length;
        const npsDetractors = npsRows.filter((r) => r.score <= 6).length;

        // Reuniões
        const next = nextByEngagement.get(e.id) ?? null;
        const last = lastByEngagement.get(e.id) ?? null;

        // Alertas
        const alerts: AlertKind[] = [];
        if (planSummary.blocked > 0) alerts.push("blocked");
        if (critical > 0) alerts.push("critical_kpi");
        if (npsScore !== null && npsScore < 0) alerts.push("low_nps");
        if (
          cycle?.expected_end_at &&
          cycle.expected_end_at < today &&
          e.status !== "completed"
        ) {
          alerts.push("behind_schedule");
        }
        if (e.status === "active" && !next) {
          const lastMs = last ? new Date(last).getTime() : null;
          const stale =
            lastMs === null || todayMs - lastMs > STALE_DAYS * 24 * 60 * 60 * 1000;
          if (stale) alerts.push("stalled");
        }

        return {
          engagement_id: e.id,
          company_id: e.company_id,
          company_name: company?.name ?? null,
          company_logo_url: company?.logo_url ?? null,
          company_segment: company?.segment ?? null,
          owner_name: owner?.name ?? null,
          owner_email: owner?.email ?? null,
          status: e.status,
          cs_user_id: csId,
          cs_name: cs?.name ?? null,
          cycle,
          current_fase: (cycle?.current_fase as Fase | null) ?? null,
          cycle_number: cycle?.cycle_number ?? null,
          ciclo_maturidade: (cycle?.ciclo_maturidade as CicloMaturidade | null) ?? null,
          pilar_principal: (cycle?.pilar_principal as Pilar | null) ?? null,
          plan_total: planSummary.total,
          plan_done: planSummary.done,
          plan_blocked: planSummary.blocked,
          plan_cancelled: planSummary.cancelled,
          execution_rate: planSummary.execution_rate,
          current_week: currentWeek,
          kpi_on_track: onTrack,
          kpi_attention: attention,
          kpi_critical: critical,
          nps_score: npsScore,
          nps_count: npsRows.length,
          nps_promoters: npsPromoters,
          nps_detractors: npsDetractors,
          next_meeting_at: next?.at ?? null,
          next_meeting_url: next?.url ?? null,
          last_meeting_at: last,
          alerts,
        };
      });

      // CSs presentes na carteira
      const csMap = new Map<string, string>();
      for (const c of clients) {
        if (c.cs_user_id && c.cs_name) csMap.set(c.cs_user_id, c.cs_name);
      }
      const csOptions = Array.from(csMap.entries())
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name));

      // Série semanal reconstruída dos timestamps já buscados (sem snapshot).
      const weekEnds = weekEndsBackFrom(todayMs, TREND_WEEKS);
      const trends = buildPortfolioTrends(
        engagements.map((e) => ({
          created_at: e.created_at,
          started_at: e.started_at,
          completed_at: e.completed_at,
        })),
        (planRes.data ?? []) as PlanActionProgress[],
        (npsRes.data ?? []) as TrendNpsRow[],
        weekEnds,
      );

      return { clients, csOptions, trends };
    },
    enabled: !!user,
  });
}
