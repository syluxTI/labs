import { useQuery } from '@tanstack/react-query';
import { useAuthContext } from '@/contexts/AuthContext';
import { maestroClient } from '@/integrations/supabase/maestro-client';


/**
 * Workspace compartilhado do Maestro (BRL-223 Fase 2b): sócios da mesma
 * empresa veem e continuam as atividades uns dos outros. Este hook resolve a
 * lista de user_ids do workspace (o próprio usuário + co-membros de qualquer
 * empresa em comum) via RPC maestro.get_workspace_member_ids — a mesma
 * definição usada pela RLS (maestro.same_workspace).
 *
 * Consumidores trocam `.eq('user_id', user.id)` por `.in('user_id', memberIds)`
 * nas tabelas de conteúdo (activity_submissions, análises, businesses).
 * Enquanto a RPC não respondeu, memberIds = [user.id] (comportamento
 * pré-Fase 2b), para nenhuma query ficar bloqueada em cascata.
 */
export function useMaestroWorkspaceMembers(): { memberIds: string[]; isLoading: boolean } {
  const { user } = useAuthContext();

  const { data, isLoading } = useQuery({
    queryKey: ['maestro-workspace-members', user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await maestroClient.rpc('get_workspace_member_ids' as never);
      if (error) return [user!.id];
      const ids = (data ?? []) as string[];
      return ids.length > 0 ? ids : [user!.id];
    },
  });

  return {
    memberIds: data ?? (user ? [user.id] : []),
    isLoading,
  };
}

// (removido — Fase 2 TI-390) useMyMaestroMemberships: o "complemento maestro"
// por vínculo do usuário ficou obsoleto — get_company_products agora responde
// pelos entitlements DA empresa (qualquer empresa, sem resolver dono), e o
// complemento vazava o card maestro para empresas sem o produto.
