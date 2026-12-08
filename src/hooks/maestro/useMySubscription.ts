import { useQuery } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMaestroWorkspaceMembers } from './useMaestroWorkspace';

// Reads the WORKSPACE's live (active|past_due) subscription joined with the
// plan catalog, plus current businesses/products counts. Sócios herdam a
// assinatura do dono (BRL-297: mesmo workspace = mesmas permissões), então a
// busca cobre todos os memberIds — os contadores de limite contam as linhas
// do assinante (dono), não as do viewer. Workspaces sem nenhum assinante
// retornam null — UI should hide plan/limit affordances in that case.
//
// maestro.subscriptions / plans / businesses / products aren't in the
// generated maestro-types yet (regen is post-deploy). The `as never` casts
// on table/column names match the loose-typing pattern used in
// useMaestroOwnership and let PostgREST drive the actual shape.

export type SubscriptionStatus = 'active' | 'past_due' | 'cancelled' | 'expired';

export interface PlanRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  max_businesses: number | null;
  max_products: number | null;
  is_consulting: boolean;
}

export interface MySubscription {
  subscription_id: string;
  plan: PlanRow;
  status: SubscriptionStatus;
  current_period_end: string | null;
  businesses_used: number;
  products_used: number;
  businesses_remaining: number | null; // null = unlimited (Enterprise)
  products_remaining: number | null;
  at_business_limit: boolean;
  at_product_limit: boolean;
}

export function useMySubscription() {
  const { user } = useAuthContext();
  const { memberIds } = useMaestroWorkspaceMembers();
  return useQuery({
    queryKey: ['my-subscription', user?.id, memberIds],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async (): Promise<MySubscription | null> => {
      if (!user) return null;

      const subRes = await maestroClient
        .from('subscriptions' as never)
        .select(
          'id, user_id, status, current_period_end, plan:plans(id, code, name, description, max_businesses, max_products, is_consulting)' as never,
        )
        .in('user_id' as never, memberIds)
        .in('status' as never, ['active', 'past_due'])
        .limit(1)
        .maybeSingle();

      const sub = subRes.data as
        | {
            id: string;
            user_id: string;
            status: SubscriptionStatus;
            current_period_end: string | null;
            plan: PlanRow | null;
          }
        | null;

      if (!sub || !sub.plan) return null;

      // Limites contam contra o ASSINANTE (dono do workspace) — os triggers
      // de limite no banco usam o mesmo user_id. "Negócios" (BRL-295, sem
      // maestro.businesses) = empresas distintas com produtos do assinante.
      const prodRes = await maestroClient
        .from('products' as never)
        .select('id, company_id' as never)
        .eq('user_id' as never, sub.user_id);

      const prodRows = (prodRes.data as Array<{ id: string; company_id: string }> | null) ?? [];
      const businesses_used = new Set(prodRows.map((p) => p.company_id)).size;
      const products_used = prodRows.length;

      const max_b = sub.plan.max_businesses;
      const max_p = sub.plan.max_products;

      return {
        subscription_id: sub.id,
        plan: sub.plan,
        status: sub.status,
        current_period_end: sub.current_period_end,
        businesses_used,
        products_used,
        businesses_remaining: max_b === null ? null : Math.max(0, max_b - businesses_used),
        products_remaining: max_p === null ? null : Math.max(0, max_p - products_used),
        at_business_limit: max_b !== null && businesses_used >= max_b,
        at_product_limit: max_p !== null && products_used >= max_p,
      };
    },
  });
}
