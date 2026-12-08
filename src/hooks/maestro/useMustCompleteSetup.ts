import { useQuery } from '@tanstack/react-query';
import { useAuthContext } from '@/contexts/AuthContext';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useMySubscription } from './useMySubscription';

// Setup gate for paid Maestro users (BRL-223, 13/07).
//
// Returns `mustCompleteSetup = true` when:
//   - the user has a live subscription (paid)
//   - AND they have no 'onboarding-maestro' submission yet
//
// MaestroLayout uses this to redirect first-time paid users to
// /maestro/onboarding, locking them on the onboarding activity (perguntas
// maestro_expectations + main_pain_points, gravadas em activity_submissions)
// until they answer. Substitui o gate antigo de "zero empresas →
// /maestro/editar-dados" (página removida). Event-cohort users are never
// gated (no subscription → mustCompleteSetup is always false); a migração de
// dados 20260713151000 pré-semeia a submissão de quem já tinha respondido no
// cadastro antigo.
//
// `isResolving` is true while the subscription / submission queries haven't
// returned for the first time — callers should hold the redirect until then
// so we don't bounce a paid user on a slow network back to the onboarding
// while their actual data is loading.

export const ONBOARDING_ACTIVITY_KEY = 'onboarding-maestro';

export function useMustCompleteSetup() {
  const { user } = useAuthContext();
  const subscriptionQuery = useMySubscription();
  const isPaid = !!subscriptionQuery.data;

  const onboardingQuery = useQuery({
    queryKey: ['maestro-onboarding-status', user?.id],
    // Só pagos são travados — não gastamos a query para evento/sócio.
    enabled: !!user && isPaid,
    queryFn: async (): Promise<boolean> => {
      const { count, error } = await maestroClient
        .from('activity_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user!.id)
        .eq('activity_key', ONBOARDING_ACTIVITY_KEY);
      if (error) throw error;
      return (count ?? 0) > 0;
    },
  });

  const isResolving =
    subscriptionQuery.isLoading || (isPaid && onboardingQuery.isLoading);

  return {
    isResolving,
    isPaid,
    mustCompleteSetup: !isResolving && isPaid && onboardingQuery.data === false,
  };
}
