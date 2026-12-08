import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { isOnboardingCompleteByJourney } from '@/lib/journey-status';

interface OnboardingStatus {
  id: string;
  user_id: string;
  boas_vindas_completed: boolean;
  palavras_ceo_completed: boolean;
  modo_trabalho_completed: boolean;
  sobre_programa_completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export function useUserOnboarding() {
  const { user, isLoading: authLoading } = useAuthContext();

  return useQuery({
    queryKey: ['user-onboarding', user?.id],
    queryFn: async (): Promise<OnboardingStatus | null> => {
      if (!user?.id) return null;

      const { data, error } = await supabase
        .schema('vanguard')
        .from('user_onboarding')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) throw error;

      return data;
    },
    enabled: !!user?.id && !authLoading,
  });
}

// Onboarding é um marco da EMPRESA, não do usuário individual. Uma empresa pode
// ter vários donos (contas diferentes, mesmo company_id); se um deles já concluiu
// o onboarding, os demais não devem ser obrigados a refazê-lo. Esta query usa a
// função SECURITY DEFINER is_my_company_onboarding_complete (a RLS de
// user_onboarding não deixa o usuário ler as linhas dos outros membros).
export function useCompanyOnboardingComplete() {
  const { company } = useAuthContext();

  return useQuery({
    queryKey: ['company-onboarding-complete', company?.id],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.rpc('is_my_company_onboarding_complete' as never);
      if (error) throw error;
      return data === true;
    },
    enabled: !!company?.id,
  });
}

export function useOnboardingProgress() {
  const { company } = useAuthContext();
  const { data: onboarding, isLoading: ownLoading } = useUserOnboarding();
  const { data: companyComplete, isLoading: companyLoading } = useCompanyOnboardingComplete();

  // O onboarding (do próprio usuário) é completo se:
  // 1. completed_at está preenchido, OU
  // 2. As 3 etapas principais (palavras_ceo, modo_trabalho, sobre_programa) estão completas
  // Nota: boas_vindas_completed é um campo legado, não é usado no fluxo atual
  const ownComplete = onboarding?.completed_at != null || (
    onboarding?.palavras_ceo_completed &&
    onboarding?.modo_trabalho_completed &&
    onboarding?.sobre_programa_completed
  );

  // journey_status é fonte de verdade: se a jornada já avançou para além do
  // cadastro/aprovação (respondendo formulários, diagnóstico, devolutiva, KRs),
  // o onboarding está implicitamente concluído — não trava a navegação só porque
  // nenhuma linha de user_onboarding foi marcada (ex.: cadastro feito via admin
  // ou empresa cuja jornada já estava em execução).
  const completeByJourney = isOnboardingCompleteByJourney(
    (company?.journey_status as string) ?? ""
  );

  // A empresa conta como onboardada se o próprio usuário concluiu OU qualquer
  // membro da empresa já concluiu OU a jornada já avançou. Isso destrava donos
  // que entram numa empresa cuja jornada (diagnóstico/devolutiva/KRs) já avançou.
  const isOnboardingComplete = !!ownComplete || companyComplete === true || completeByJourney;

  const completedSteps = onboarding ? [
    onboarding.palavras_ceo_completed,
    onboarding.modo_trabalho_completed,
    onboarding.sobre_programa_completed,
  ].filter(Boolean).length : 0;

  return {
    onboarding,
    isLoading: ownLoading || companyLoading,
    isOnboardingComplete,
    completedSteps,
    totalSteps: 3,
  };
}

export function useUpdateOnboarding() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: Partial<Omit<OnboardingStatus, 'id' | 'user_id' | 'created_at' | 'updated_at'>>) => {
      if (!user) throw new Error('Not authenticated');

      // Primeiro tenta buscar registro existente
      const { data: existing } = await supabase
        .schema('vanguard')
        .from('user_onboarding')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (existing) {
        // Atualiza registro existente
        const { data, error } = await supabase
          .schema('vanguard')
          .from('user_onboarding')
          .update(updates)
          .eq('user_id', user.id)
          .select()
          .single();

        if (error) throw error;
        return data;
      } else {
        // Cria novo registro
        const { data, error } = await supabase
          .schema('vanguard')
          .from('user_onboarding')
          .insert({
            user_id: user.id,
            ...updates,
          })
          .select()
          .single();

        if (error) throw error;
        return data;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-onboarding', user?.id] });
    },
  });
}

export function useCompleteOnboardingStep() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const { data: onboarding } = useUserOnboarding();

  return useMutation({
    mutationFn: async (step: 'boas_vindas' | 'palavras_ceo' | 'modo_trabalho' | 'sobre_programa') => {
      if (!user) throw new Error('Not authenticated');

      const stepField = `${step}_completed` as const;
      const updates: Record<string, boolean | string> = {
        [stepField]: true,
      };

      // Se é o último passo e todos os outros estão completos, marca completed_at
      if (step === 'sobre_programa') {
        const allOthersComplete = 
          onboarding?.palavras_ceo_completed && 
          onboarding?.modo_trabalho_completed;
        
        if (allOthersComplete) {
          updates.completed_at = new Date().toISOString();
        }
      }

      // Primeiro tenta buscar registro existente
      const { data: existing } = await supabase
        .schema('vanguard')
        .from('user_onboarding')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (existing) {
        const { data, error } = await supabase
          .schema('vanguard')
          .from('user_onboarding')
          .update(updates)
          .eq('user_id', user.id)
          .select()
          .single();

        if (error) throw error;
        return data;
      } else {
        const { data, error } = await supabase
          .schema('vanguard')
          .from('user_onboarding')
          .insert({
            user_id: user.id,
            [stepField]: true,
          })
          .select()
          .single();

        if (error) throw error;
        return data;
      }
    },
    onMutate: async (step) => {
      // Optimistic update: atualiza o cache imediatamente
      await queryClient.cancelQueries({ queryKey: ['user-onboarding', user?.id] });
      
      const previousData = queryClient.getQueryData(['user-onboarding', user?.id]);
      
      queryClient.setQueryData(['user-onboarding', user?.id], (old: any) => {
        if (!old) return old;
        const stepField = `${step}_completed`;
        const newData = { ...old, [stepField]: true };
        
        // Se é o último passo e todos os outros estão completos
        if (step === 'sobre_programa' && 
            newData.palavras_ceo_completed && 
            newData.modo_trabalho_completed) {
          newData.completed_at = new Date().toISOString();
        }
        
        return newData;
      });
      
      return { previousData };
    },
    onError: (_err, _step, context) => {
      // Rollback em caso de erro
      if (context?.previousData) {
        queryClient.setQueryData(['user-onboarding', user?.id], context.previousData);
      }
    },
    onSettled: () => {
      // Revalidar depois para garantir sincronização
      queryClient.invalidateQueries({ queryKey: ['user-onboarding', user?.id] });
    },
  });
}
