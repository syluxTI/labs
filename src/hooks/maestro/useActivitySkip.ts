import { useMutation, useQueryClient } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useAuthContext } from '@/contexts/AuthContext';
import { locateActivity } from '@/lib/maestro/activity-catalog';
import { useCompletedActivities } from './useCompletedActivities';
import type { SubmissionTarget } from './useActivitySubmission';

// BRL-340: "Não possuo esses dados".
//
// O cliente marca a atividade como pulada em vez de inventar dados só para
// destravar o Playbook/Planejamento. O skip é uma linha em
// maestro.activity_submissions com status='skipped' — ver a migração
// 20260720160000_brl340_activity_skip.sql para o porquê de reaproveitar a
// tabela.
//
// Duas garantias que vêm do banco, não daqui:
//   - pular NÃO consome tentativa (o trigger de cap do BRL-318 só conta
//     status='completed');
//   - só existe UM skip vivo por (usuário, atividade, alvo) — o índice parcial
//     único devolve 23505 no segundo, que tratamos como sucesso.

export function useActivitySkip(activityKey: string, target: SubmissionTarget) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const completion = useCompletedActivities();

  const invalidate = () => {
    // Mesmas chaves que useActivitySubmission invalida — o skip muda o estado
    // da atividade e o progresso dos capstones.
    queryClient.invalidateQueries({ queryKey: ['maestro-activity-submission', activityKey] });
    queryClient.invalidateQueries({ queryKey: ['maestro-completed-activities', user?.id] });
    queryClient.invalidateQueries({ queryKey: ['maestro-profile-context', user?.id] });
  };

  const skip = useMutation({
    mutationFn: async (): Promise<void> => {
      if (!user) throw new Error('not authenticated');
      // day/bloco_id são NOT NULL. Atividades fora do programa (ferramentas com
      // página própria) não têm localização — 0/0 mantém o insert válido sem
      // fingir uma posição no currículo.
      const loc = locateActivity(activityKey);

      const payload: Record<string, unknown> = {
        user_id: user.id,
        activity_key: activityKey,
        day: loc?.day ?? 0,
        bloco_id: loc?.blocoId ?? 0,
        input: {},
        output: { skipped: true },
        status: 'skipped',
        model: null,
      };
      if (target?.businessId) payload.company_id = target.businessId;
      if (target?.productId) payload.product_id = target.productId;

      const { error } = await maestroClient
        .from('activity_submissions')
        .insert(payload as never);

      // 23505 = já existe um skip vivo para este alvo (duplo clique, ou outra
      // aba). O estado desejado já é o atual — não é erro para o cliente.
      if (error && error.code !== '23505') throw error;
    },
    onSuccess: invalidate,
  });

  const unskip = useMutation({
    mutationFn: async (): Promise<void> => {
      if (!user) throw new Error('not authenticated');
      // RPC em vez de DELETE: arquiva antes de remover e é fechada em
      // auth.uid() + status='skipped' no banco.
      const { error } = await maestroClient.rpc('unskip_activity' as never, {
        p_activity_key: activityKey,
        p_company_id: target?.businessId ?? null,
        p_product_id: target?.productId ?? null,
      } as never);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  return {
    isSkipped: completion.isSkipped(activityKey),
    // Quem já respondeu não precisa do botão de pular — o gate usa isto para
    // esconder a saída depois que a atividade virou conteúdo.
    isCompleted: completion.isCompleted(activityKey),
    isLoading: completion.isLoading,
    skip: skip.mutateAsync,
    unskip: unskip.mutateAsync,
    isPending: skip.isPending || unskip.isPending,
    error: (skip.error ?? unskip.error) as Error | null,
  };
}
