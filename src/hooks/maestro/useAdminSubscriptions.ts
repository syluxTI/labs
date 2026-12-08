import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { supabase } from '@/integrations/supabase/client';
import { PLAYBOOK_ACTIVITY_KEY } from '@/lib/maestro/playbook-sources';
import { PLANEJAMENTO_ACTIVITY_KEY } from '@/lib/maestro/planejamento-sources';
import type { SubscriptionStatus, PlanRow } from './useMySubscription';

// Admin-side view of every paid Maestro user with their current plan and
// status, plus mutations to assign/change/cancel a subscription. This is the
// admin counterpart to useMySubscription.

export interface AdminSubscriberRow {
  user_id: string;
  email: string;
  full_name: string | null;
  granted_at: string | null;
  subscription: {
    id: string;
    status: SubscriptionStatus;
    started_at: string;
    plan_id: string;
    plan_code: string;
    plan_name: string;
  } | null;
}

const QK = ['maestro-admin-subscriptions'] as const;

export function useAdminSubscriptions(enabled: boolean) {
  return useQuery({
    queryKey: QK,
    enabled,
    queryFn: async (): Promise<AdminSubscriberRow[]> => {
      // 1. Every paid user (cohort marker).
      const paidRes = await maestroClient
        .from('paid_subscriptions')
        .select('user_id, granted_at');
      if (paidRes.error) throw paidRes.error;
      const paidRows = paidRes.data ?? [];
      const userIds = paidRows.map((r) => r.user_id);
      if (userIds.length === 0) return [];

      // 2. Profile + live subscription + plan, in parallel. Pessoa vem de
      // public.profiles (BRL-223 Fase 2b — business_profiles quarentenada).
      // Subscriptions table not in the regenerated types yet — loose cast
      // pattern.
      const [profilesRes, subsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, email')
          .in('id', userIds),
        maestroClient
          .from('subscriptions' as never)
          .select(
            'id, user_id, status, started_at, plan_id, plan:plans(code, name)' as never,
          )
          .in('user_id' as never, userIds)
          .in('status' as never, ['active', 'past_due']),
      ]);
      if (profilesRes.error) throw profilesRes.error;
      if (subsRes.error) throw subsRes.error;

      const profileById = new Map(
        (profilesRes.data ?? []).map((p) => [p.id, p]),
      );
      const subByUser = new Map<string, AdminSubscriberRow['subscription']>();
      for (const row of (subsRes.data as unknown as Array<{
        id: string;
        user_id: string;
        status: SubscriptionStatus;
        started_at: string;
        plan_id: string;
        plan: { code: string; name: string } | null;
      }>) ?? []) {
        subByUser.set(row.user_id, {
          id: row.id,
          status: row.status,
          started_at: row.started_at,
          plan_id: row.plan_id,
          plan_code: row.plan?.code ?? '',
          plan_name: row.plan?.name ?? '',
        });
      }

      return paidRows
        .map((r): AdminSubscriberRow => {
          const profile = profileById.get(r.user_id);
          return {
            user_id: r.user_id,
            email: profile?.email ?? '',
            full_name: profile?.full_name ?? null,
            granted_at: r.granted_at,
            subscription: subByUser.get(r.user_id) ?? null,
          };
        })
        .sort((a, b) => (b.granted_at ?? '').localeCompare(a.granted_at ?? ''));
    },
  });
}

// Contagem dos PDFs finais gerados no Maestro: o Planejamento e o Playbook são
// os dois documentos consolidados que o cliente baixa em PDF, e cada geração
// fica registrada como uma submissão com a activity_key correspondente. RLS:
// policy "Admins can view all activity submissions" (maestro.is_admin) libera a
// leitura agregada para o staff.
export interface MaestroDocCounts {
  planejamento: number;
  playbook: number;
}

export function useMaestroDocCounts(enabled: boolean) {
  return useQuery({
    queryKey: ['maestro-doc-counts'],
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<MaestroDocCounts> => {
      const countFor = async (activityKey: string): Promise<number> => {
        const { count, error } = await maestroClient
          .from('activity_submissions')
          .select('*', { count: 'exact', head: true })
          .eq('activity_key', activityKey)
          .eq('status', 'completed');
        if (error) throw error;
        return count ?? 0;
      };
      const [planejamento, playbook] = await Promise.all([
        countFor(PLANEJAMENTO_ACTIVITY_KEY),
        countFor(PLAYBOOK_ACTIVITY_KEY),
      ]);
      return { planejamento, playbook };
    },
  });
}

// Fotografia dos KPIs do Maestro 30 dias atrás, pro badge "vs mês passado" dos
// cards. Assinaturas: reconstruída a partir de started_at/cancelled_at — uma
// assinatura estava ativa no corte se começou antes dele e (ainda está ativa
// OU foi cancelada depois dele). Docs: contagem de submissões criadas antes do
// corte. Limitação conhecida: linhas apagadas de paid_subscriptions levam as
// subscriptions junto (FK cascade), então o histórico só cobre a coorte atual.
export interface MaestroKpiBaseline {
  active: number;
  pro: number;
  business: number;
  planejamento: number;
  playbook: number;
}

export function useMaestroKpiBaseline(enabled: boolean) {
  return useQuery({
    queryKey: ['maestro-kpi-baseline'],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<MaestroKpiBaseline> => {
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const cutoffIso = cutoff.toISOString();

      const docCountBefore = async (activityKey: string): Promise<number> => {
        const { count, error } = await maestroClient
          .from('activity_submissions')
          .select('*', { count: 'exact', head: true })
          .eq('activity_key', activityKey)
          .eq('status', 'completed')
          .lt('created_at', cutoffIso);
        if (error) throw error;
        return count ?? 0;
      };

      const [subsRes, planejamento, playbook] = await Promise.all([
        maestroClient
          .from('subscriptions' as never)
          .select('status, started_at, cancelled_at, plan:plans(code)' as never)
          .in('status' as never, ['active', 'past_due', 'cancelled']),
        docCountBefore(PLANEJAMENTO_ACTIVITY_KEY),
        docCountBefore(PLAYBOOK_ACTIVITY_KEY),
      ]);
      if (subsRes.error) throw subsRes.error;

      let active = 0;
      let pro = 0;
      let business = 0;
      for (const row of (subsRes.data as unknown as Array<{
        status: SubscriptionStatus;
        started_at: string;
        cancelled_at: string | null;
        plan: { code: string } | null;
      }>) ?? []) {
        if (new Date(row.started_at) > cutoff) continue;
        const activeAtCutoff =
          row.status === 'active' || row.status === 'past_due'
            ? true
            : row.cancelled_at !== null && new Date(row.cancelled_at) > cutoff;
        if (!activeAtCutoff) continue;
        active += 1;
        if (row.plan?.code === 'pro') pro += 1;
        if (row.plan?.code === 'business') business += 1;
      }

      return { active, pro, business, planejamento, playbook };
    },
  });
}

export function usePlansCatalog() {
  return useQuery({
    queryKey: ['maestro-plans-catalog'],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<PlanRow[]> => {
      const { data, error } = await maestroClient
        .from('plans' as never)
        .select(
          'id, code, name, description, max_businesses, max_products, is_consulting' as never,
        )
        .eq('is_active' as never, true)
        .order('display_order' as never, { ascending: true });
      if (error) throw error;
      return (data as unknown as PlanRow[] | null) ?? [];
    },
  });
}

// Assigns a Maestro plan to a user. Routes through public.grant_product_access
// so every grant — new OR plan switch — also provisions shared.product_access,
// maestro.user_roles, paid_subscriptions, business_profiles, and a primary
// businesses row. The previous raw INSERT/UPDATE on maestro.subscriptions
// skipped all of those and produced users with a Business plan but a locked
// Maestro tile (no product_access) — see fix/assign-plan-grants-product-access.
export function useAssignPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      user_id,
      plan_code,
    }: {
      user_id: string;
      plan_code: 'pro' | 'business';
    }) => {
      const { error } = await supabase.rpc('grant_product_access', {
        p_user_id: user_id,
        p_product: 'maestro',
        p_plan_code: plan_code,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK });
      queryClient.invalidateQueries({ queryKey: ['my-subscription'] });
    },
  });
}

// Cancels a Maestro subscription. Routes through public.revoke_product_access
// so the entitlement is also soft-revoked — keeping product_access in sync
// with the live subscription. Without this, a cancelled user keeps a locked
// Maestro tile that the access gate would still let through.
export function useCancelSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ user_id }: { user_id: string }) => {
      const { error } = await supabase.rpc('revoke_product_access', {
        p_user_id: user_id,
        p_product: 'maestro',
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QK });
      queryClient.invalidateQueries({ queryKey: ['my-subscription'] });
    },
  });
}

