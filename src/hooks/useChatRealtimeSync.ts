import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

// ============================================================================
// Chat — invalidação por evento, no lugar do polling
// ============================================================================
//
// Antes, quatro queries diferentes pesquisavam `chat_messages` a cada 10s cada
// (badge de não-lidas do CORE e do Vanguard + os dois toasters de mensagem
// nova). Com a aba aberta e parada isso sozinho já eram ~24 requisições por
// minuto, para sempre, mesmo sem nenhuma mensagem chegar.
//
// Aqui um único canal escuta INSERT em `public.chat_messages` (publicada na
// migração 20260804170000) e invalida as chaves de quem lê chat. A lógica de
// cada consumidor não muda — só o gatilho, que deixa de ser relógio e passa a
// ser o próprio evento. De quebra a notificação chega na hora, em vez de
// esperar até 10s.
//
// Os consumidores mantêm um `refetchInterval` longo como rede de segurança:
// websocket cai calado (proxy, aba suspensa, deploy do Realtime) e sem isso a
// notificação pararia de chegar sem ninguém perceber.
//
// RLS continua valendo — o Realtime avalia as policies por assinante, então
// cada um só recebe evento de mensagem que já podia ler.

/** Chaves (por prefixo) de tudo que deriva de `chat_messages`. */
const CHAT_QUERY_PREFIXES: ReadonlyArray<readonly unknown[]> = [
  // CORE
  ["core-incoming-probe"],
  ["core-unread-company-chats"],
  ["core-inbox-conversations"],
  // Vanguard
  ["vanguard-incoming-probe"],
  ["vanguard-unread-scoped"],
  ["vanguard-unread-company-chats"],
  // Thread aberta (ambos os produtos)
  ["chat-messages"],
];

export function useChatRealtimeSync() {
  const qc = useQueryClient();
  const { user } = useAuthContext();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("chat-realtime-sync")
      .on(
        "postgres_changes",
        // UPDATE entra junto porque `is_read` vira false→true quando alguém lê
        // em outra aba, e o badge precisa acompanhar.
        { event: "*", schema: "public", table: "chat_messages" },
        () => {
          for (const prefix of CHAT_QUERY_PREFIXES) {
            qc.invalidateQueries({ queryKey: prefix as readonly unknown[] });
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc, userId]);
}

/** Componente fino só pra montar o hook — vive ao lado de <SharedDataSync />. */
export function ChatRealtimeSync() {
  useChatRealtimeSync();
  return null;
}
