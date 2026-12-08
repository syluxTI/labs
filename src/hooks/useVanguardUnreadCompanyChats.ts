/**
 * BRL-349 — empresas com mensagem de cliente não lida no Vanguard. O chat é da
 * equipe (como o CORE): conta a conversa de qualquer empresa, não só as da
 * carteira de quem está logado.
 *
 * Usado pelo ponto vermelho de "novas mensagens" no ícone do Vanguard na
 * barra de produtos (ProductTopbar), em paridade com o CORE.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

export function useVanguardUnreadCompanyChats() {
  const { user, role } = useAuthContext();
  const eligible = role === "cs" || role === "consultant";

  return useQuery({
    queryKey: ["vanguard-unread-company-chats", user?.id],
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from("chat_messages")
        .select("company_id")
        .eq("product", "vanguard")
        .eq("sender_type", "client")
        .eq("is_read", false);
      if (error) throw error;
      return [...new Set((data ?? []).map((m) => m.company_id))];
    },
    enabled: eligible && !!user?.id,
    // Rede de segurança do Realtime (useChatRealtimeSync), não o caminho
    // principal: o refetch de verdade vem do evento de INSERT em chat_messages.
    refetchInterval: 300_000,
  });
}
