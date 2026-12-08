import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMaestroOwnership } from './useMaestroOwnership';
import { useMaestroProgram } from './useMaestroProgram';
import { useMaestroWorkspaceMembers } from './useMaestroWorkspace';
import { useResolvedActiveTarget } from './useResolvedActiveTarget';
import { useCompletedActivities } from './useCompletedActivities';
import {
  DASHBOARD_METRICS,
  DASHBOARD_STAGES,
  buildLevers,
  computeProgress,
  readMetricSeries,
  readStages,
  resolveBaseRevenue,
  type MetricSeries,
  type DashboardCompany,
  type DashboardLever,
  type DashboardSubmission,
  type ProgressSummary,
  type StageReading,
  type BaseRevenue,
} from '@/lib/maestro/dashboard';
import { PLANEJAMENTO_ACTIVITY_KEY } from '@/lib/maestro/planejamento-sources';
import type { PlanejamentoOutput } from '@/integrations/supabase/maestro-types';

// Dados do Dashboard (aba default do Maestro). Três leituras separadas de
// propósito:
//
//  1. `datas`  — só activity_key + created_at de TODAS as submissões. Alimenta
//     o ritmo ("atividades por semana") sem arrastar os jsonb gigantes do
//     Playbook/Planejamento para o cliente.
//  2. `rows`   — input + output apenas das atividades que o Dashboard mede.
//  3. `plano`  — a última submissão do Planejamento, para a faixa de próximos
//     passos.
//
// Escopo: tudo é filtrado pelo workspace (memberIds — submissão de sócio conta)
// e pelo negócio ativo. Somar números de duas empresas do mesmo dono produziria
// um gráfico sem significado, então linhas de OUTRA empresa são descartadas;
// linhas sem company_id (cohort de evento e submissões antigas) são aceitas,
// como no resto do Maestro.

const DASHBOARD_ACTIVITY_KEYS = Array.from(
  new Set<string>([
    ...DASHBOARD_METRICS.map((m) => m.activityKey),
    ...DASHBOARD_STAGES.map((s) => s.activityKey),
    // Alavanca de projeção que não é métrica nem estágio.
    'bloco-9-impacto-branding',
  ]),
);



type DateRow = { activity_key: string; created_at: string; company_id: string | null };

/**
 * Descarta linhas de OUTRA empresa. `company_id` nulo passa: cohort de evento
 * e submissões anteriores ao BRL-295 nascem sem tag, e somar duas empresas do
 * mesmo dono produziria um gráfico sem significado.
 */
function inScope<T extends { company_id: string | null }>(
  rows: T[],
  scopeId: string | null,
): T[] {
  if (!scopeId) return rows;
  return rows.filter((r) => !r.company_id || r.company_id === scopeId);
}

type ContentRow = DateRow & {
  input: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
};

export interface MaestroDashboardData {
  company: DashboardCompany | null;
  stages: StageReading[];
  metrics: MetricSeries[];
  levers: DashboardLever[];
  base: BaseRevenue | null;
  progress: ProgressSummary;
  plano: PlanejamentoOutput | null;
  /**
   * Escopo ativo da sessão. Vai para `activityHref` nos CTAs, que anexa
   * `?product=` / `?business=` ao deep-link — a atividade abre já apontada
   * para o mesmo negócio que o Dashboard está medindo.
   */
  target: { businessId: string | null; productId: string | null };
  isLoading: boolean;
}

export function useMaestroDashboard(): MaestroDashboardData {
  const { user } = useAuthContext();
  const { memberIds } = useMaestroWorkspaceMembers();
  const ownership = useMaestroOwnership();
  const activeTarget = useResolvedActiveTarget();
  const program = useMaestroProgram();
  const { completed, skipped, isLoading: completionLoading } = useCompletedActivities();

  // Empresa do escopo ativo. No cohort de evento o ownership sintetiza um
  // business a partir da empresa compartilhada, e `company_id` é a linha
  // canônica em shared.companies.
  const companyId = useMemo(() => {
    const businesses = ownership.data?.businesses ?? [];
    const active =
      businesses.find((b) => b.id === activeTarget.businessId) ??
      businesses.find((b) => b.is_primary) ??
      businesses[0] ??
      null;
    return active?.company_id ?? active?.id ?? null;
  }, [ownership.data, activeTarget.businessId]);

  const companyQ = useQuery({
    queryKey: ['maestro-dashboard-company', companyId],
    enabled: !!companyId,
    staleTime: 60_000,
    queryFn: async (): Promise<DashboardCompany | null> => {
      const { data, error } = await supabase
        .from('companies')
        .select('name, segment, current_monthly_revenue, average_ticket, number_employees')
        .eq('id', companyId!)
        .maybeSingle();
      if (error) throw error;
      return (data as DashboardCompany | null) ?? null;
    },
  });

  const datesQ = useQuery({
    queryKey: ['maestro-dashboard-dates', user?.id, memberIds],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<DateRow[]> => {
      const { data, error } = await maestroClient
        .from('activity_submissions')
        .select('activity_key, created_at, company_id')
        .in('user_id', memberIds)
        .eq('status', 'completed');
      if (error) throw error;
      return (data as unknown as DateRow[]) ?? [];
    },
  });

  const contentQ = useQuery({
    queryKey: ['maestro-dashboard-content', user?.id, memberIds],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<ContentRow[]> => {
      const { data, error } = await maestroClient
        .from('activity_submissions')
        .select('activity_key, created_at, company_id, input, output')
        .in('user_id', memberIds)
        .in('activity_key', DASHBOARD_ACTIVITY_KEYS)
        .eq('status', 'completed')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data as unknown as ContentRow[]) ?? [];
    },
  });

  const planoQ = useQuery({
    queryKey: ['maestro-dashboard-plano', user?.id, memberIds],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<PlanejamentoOutput | null> => {
      const { data, error } = await maestroClient
        .from('activity_submissions')
        .select('output, created_at, company_id')
        .in('user_id', memberIds)
        .eq('activity_key', PLANEJAMENTO_ACTIVITY_KEY)
        .eq('status', 'completed')
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) throw error;
      const row = (data as unknown as Array<{ output: unknown }> | null)?.[0];
      return (row?.output as PlanejamentoOutput | null) ?? null;
    },
  });

  const submissions = useMemo<DashboardSubmission[]>(
    () =>
      inScope(contentQ.data ?? [], activeTarget.businessId).map((r) => ({
        activity_key: r.activity_key,
        input: r.input,
        output: r.output,
        created_at: r.created_at,
      })),
    [contentQ.data, activeTarget.businessId],
  );

  const metrics = useMemo(() => readMetricSeries(submissions), [submissions]);
  const stages = useMemo(() => readStages(submissions), [submissions]);
  const levers = useMemo(() => buildLevers(metrics, submissions), [metrics, submissions]);
  const base = useMemo(
    () => resolveBaseRevenue(companyQ.data ?? null, metrics, submissions),
    [companyQ.data, metrics, submissions],
  );

  const progress = useMemo(
    () =>
      computeProgress(
        program,
        completed,
        skipped,
        inScope(datesQ.data ?? [], activeTarget.businessId).map((r) => r.created_at),
      ),
    [program, completed, skipped, datesQ.data, activeTarget.businessId],
  );

  return {
    company: companyQ.data ?? null,
    stages,
    metrics,
    levers,
    base,
    progress,
    plano: planoQ.data ?? null,
    target: { businessId: activeTarget.businessId, productId: activeTarget.productId },
    isLoading:
      contentQ.isLoading ||
      datesQ.isLoading ||
      planoQ.isLoading ||
      completionLoading ||
      ownership.isLoading ||
      (!!companyId && companyQ.isLoading),
  };
}
