import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import type { ChatProduct } from "@/hooks/useChatMessages";

export interface ChatParticipant {
  id: string;
  company_id: string;
  user_id: string;
  added_by: string | null;
  role: string;
  joined_at: string;
  left_at: string | null;
  profile?: {
    full_name: string | null;
    email: string;
    avatar_url: string | null;
  };
}

/**
 * Participantes do chat de uma empresa, scoped por produto. Consultor
 * adicionado a um chat CORE não aparece em participantes do chat
 * Vanguard da mesma empresa.
 */
export function useChatParticipants(
  companyId: string | undefined,
  product: ChatProduct,
) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();

  const participantsQuery = useQuery({
    queryKey: ["chat-participants", companyId, product],
    queryFn: async () => {
      if (!companyId) return [];

      const { data, error } = await supabase
        .from("chat_participants")
        .select("*")
        .eq("company_id", companyId)
        .eq("product", product)
        .is("left_at", null);

      if (error) throw error;

      // Fetch profiles for participants
      const userIds = data.map((p) => p.user_id);
      if (userIds.length === 0) return [];

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url")
        .in("id", userIds);

      return data.map((p) => ({
        ...p,
        profile: profiles?.find((pr) => pr.id === p.user_id),
      })) as ChatParticipant[];
    },
    enabled: !!companyId,
  });

  const addConsultantMutation = useMutation({
    mutationFn: async (consultantUserId: string) => {
      if (!companyId || !user?.id) throw new Error("Missing data");

      const { data, error } = await supabase
        .from("chat_participants")
        .insert({
          company_id: companyId,
          user_id: consultantUserId,
          added_by: user.id,
          role: "consultant",
          product,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-participants", companyId, product] });
      queryClient.invalidateQueries({ queryKey: ["inbox-conversations"] });
      queryClient.invalidateQueries({ queryKey: ["inbox-linked-companies"] });
      queryClient.invalidateQueries({ queryKey: ["core-inbox-conversations"] });
      queryClient.invalidateQueries({ queryKey: ["core-inbox-linked-companies"] });
    },
  });

  const removeConsultantMutation = useMutation({
    mutationFn: async (participantId: string) => {
      const { error } = await supabase
        .from("chat_participants")
        .update({ left_at: new Date().toISOString() })
        .eq("id", participantId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-participants", companyId, product] });
      queryClient.invalidateQueries({ queryKey: ["inbox-conversations"] });
      queryClient.invalidateQueries({ queryKey: ["inbox-linked-companies"] });
      queryClient.invalidateQueries({ queryKey: ["core-inbox-conversations"] });
      queryClient.invalidateQueries({ queryKey: ["core-inbox-linked-companies"] });
    },
  });

  return {
    participants: participantsQuery.data || [],
    isLoading: participantsQuery.isLoading,
    addConsultant: addConsultantMutation.mutateAsync,
    removeConsultant: removeConsultantMutation.mutateAsync,
    isAdding: addConsultantMutation.isPending,
    isRemoving: removeConsultantMutation.isPending,
  };
}

/**
 * Conta empresas em que o user atual saiu do chat (left_at IS NOT NULL) e
 * NÃO voltou (sem row ativa). Usado pra render condicional da aba
 * "Concluídos" no `InboxSidebar` — quando 0, esconde a aba.
 *
 * Distinct por (company_id) — múltiplas saídas pra mesma empresa contam 1.
 */
export function useChatHistoryCount(product: ChatProduct) {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: ["chat-history-count", user?.id, product],
    queryFn: async (): Promise<number> => {
      if (!user?.id) return 0;
      const { data: historicalRows } = await supabase
        .from("chat_participants")
        .select("company_id")
        .eq("user_id", user.id)
        .eq("product", product)
        .not("left_at", "is", null);
      const historicalCompanies = new Set(
        (historicalRows ?? [])
          .map((r) => r.company_id)
          .filter((id): id is string => !!id),
      );
      if (historicalCompanies.size === 0) return 0;
      const { data: activeRows } = await supabase
        .from("chat_participants")
        .select("company_id")
        .eq("user_id", user.id)
        .eq("product", product)
        .is("left_at", null);
      for (const r of activeRows ?? []) {
        if (r.company_id) historicalCompanies.delete(r.company_id);
      }
      return historicalCompanies.size;
    },
    enabled: !!user?.id,
    refetchInterval: 30000,
  });
}
