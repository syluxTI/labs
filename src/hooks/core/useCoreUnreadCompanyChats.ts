/**
 * Companies CORE com mensagens não-lidas — pra badge "Inbox" no sidebar e
 * pro toast de login (CoreNewMessagesNotice).
 *
 * BRL-348: o chat do CORE virou grupo — todo consultor/CS interno participa
 * de toda conversa. A leitura é POR USUÁRIO (chat_message_reads): o badge
 * conta companies com >=1 mensagem de cliente que ESTE usuário ainda não leu.
 * Quando um consultor lê, NÃO zera pro CS (cada um tem seu estado). A RPC
 * `core_unread_companies_for_me` resolve isso no banco.
 *
 * Polling 10s (mesma cadência do Vanguard).
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export function useCoreUnreadCompanyChats() {
  const { isStaff, user } = useAuthContext();

  return useQuery({
    queryKey: ["core-unread-company-chats", user?.id],
    queryFn: async (): Promise<string[]> => {
      if (!user?.id) return [];

      const { data, error } = await (
        supabase as unknown as {
          rpc: (
            fn: string,
          ) => Promise<{ data: string[] | null; error: { message: string } | null }>;
        }
      ).rpc("core_unread_companies_for_me");
      if (error) throw new Error(error.message);

      return data ?? [];
    },
    enabled: isStaff && !!user?.id,
    // Rede de segurança do Realtime (useChatRealtimeSync), não o caminho
    // principal: o refetch de verdade vem do evento de INSERT em chat_messages.
    refetchInterval: 300_000,
  });
}
