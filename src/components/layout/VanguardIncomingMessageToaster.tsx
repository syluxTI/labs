/**
 * BRL-349 — aviso AO VIVO de mensagem nova pro consultor/CS do Vanguard.
 *
 * Espelha o `CoreIncomingMessageToaster`: o chat é da equipe, então todo
 * consultor/CS é avisado da mensagem de qualquer cliente — não só da carteira
 * (trocar o consultor principal tirava o aviso de quem estava conversando).
 * Dispara toast + som + (aba fora de foco, permissão concedida) a notificação
 * NATIVA do navegador quando um cliente manda mensagem — exceto se o staff já
 * está com o chat daquele cliente aberto (respondendo).
 *
 * Montado no App (como o do CORE), não no ConsultorLayout: o staff fica sabendo
 * da mensagem esteja onde estiver — Hub, CORE ou outro produto.
 *
 * Também mantém o badge `(N)` no título da aba e um resumo no login (1x/sessão).
 * Sem Realtime — polling 10s (em background também, pra notificar com a aba
 * sem foco).
 */
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { playChatPing } from "@/lib/chat-sound";
import { showChatNotification } from "@/lib/browser-notifications";
import { useRequestBrowserNotifications } from "@/hooks/useRequestBrowserNotifications";
import { useUnreadTabBadge } from "@/hooks/useUnreadTabBadge";
import { getActiveChat } from "@/lib/activeChat";

const VANGUARD_RED = "#93000E";

interface ProbeMsg {
  id: string;
  company_id: string;
  content: string | null;
  created_at: string;
  attachment_path: string | null;
  attachment_type: string | null;
}

function previewOf(m: ProbeMsg): string {
  if (m.content) return m.content.length > 90 ? `${m.content.slice(0, 90)}…` : m.content;
  if (m.attachment_type?.startsWith("image/")) return "[Imagem]";
  if (m.attachment_type?.startsWith("audio/")) return "[Áudio]";
  if (m.attachment_path) return "[Arquivo]";
  return "";
}

export function VanguardIncomingMessageToaster() {
  const { user, role } = useAuthContext();
  const navigate = useNavigate();
  const isEligible = role === "cs" || role === "consultant";

  // Pede a permissão nativa do navegador ao staff do Vanguard.
  useRequestBrowserNotifications(isEligible);

  // 1. Probe reativo: mensagens de cliente recentes. Poll também em
  //    background — é aí (aba sem foco) que a notificação nativa deve aparecer.
  const { data: recent = [] } = useQuery({
    queryKey: ["vanguard-incoming-probe", user?.id],
    queryFn: async (): Promise<ProbeMsg[]> => {
      const { data, error } = await supabase
        .from("chat_messages")
        .select("id, company_id, content, created_at, attachment_path, attachment_type")
        .eq("product", "vanguard")
        .eq("sender_type", "client")
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return (data ?? []) as unknown as ProbeMsg[];
    },
    enabled: isEligible && !!user?.id,
    // Rede de segurança do Realtime (useChatRealtimeSync), não o caminho
    // principal: o refetch de verdade vem do evento de INSERT em chat_messages.
    refetchInterval: 300_000,
    refetchIntervalInBackground: true,
  });

  // 2. Não-lidas → badge da aba + resumo de login.
  const unreadQuery = useQuery({
    queryKey: ["vanguard-unread-scoped", user?.id],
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
    enabled: isEligible && !!user?.id,
    // Rede de segurança do Realtime (useChatRealtimeSync), não o caminho
    // principal: o refetch de verdade vem do evento de INSERT em chat_messages.
    refetchInterval: 300_000,
  });
  const unreadCount = (unreadQuery.data ?? []).length;
  useUnreadTabBadge(isEligible ? unreadCount : 0);

  // Resumo de login (1x por sessão).
  useEffect(() => {
    if (!isEligible || !user?.id || !unreadQuery.isSuccess || unreadCount <= 0) return;
    const flagKey = `vanguard-new-messages-notice:${user.id}`;
    if (sessionStorage.getItem(flagKey)) return;
    sessionStorage.setItem(flagKey, "1");
    toast.info(
      unreadCount === 1
        ? "Você tem mensagens de 1 cliente aguardando resposta"
        : `Você tem mensagens de ${unreadCount} clientes aguardando resposta`,
      {
        description: "Abra o Inbox do Vanguard para responder.",
        duration: 8000,
        action: { label: "Ver mensagens", onClick: () => navigate("/vanguard/inbox") },
        actionButtonStyle: { backgroundColor: VANGUARD_RED, color: "#fff" },
      },
    );
  }, [isEligible, user?.id, unreadQuery.isSuccess, unreadCount, navigate]);

  // Alerta reativo por mensagem nova.
  const cursorRef = useRef<string | null>(null);
  const readyRef = useRef(false);

  useEffect(() => {
    if (!isEligible || !user?.id || recent.length === 0) return;

    const newest = recent[0].created_at;

    // Primeiro carregamento: fixa o cursor sem avisar o histórico.
    if (!readyRef.current) {
      cursorRef.current = newest;
      readyRef.current = true;
      return;
    }

    const cursor = cursorRef.current;
    if (!cursor || newest <= cursor) return;

    const active = getActiveChat();
    const activeCompanyId =
      active?.product === "vanguard" ? active.companyId : null;

    // Novas desde o cursor, exceto as do chat que já está aberto.
    const fresh = recent.filter(
      (m) => m.created_at > cursor && m.company_id !== activeCompanyId,
    );
    cursorRef.current = newest;
    if (fresh.length === 0) return;

    playChatPing();

    void (async () => {
      const ids = Array.from(new Set(fresh.map((m) => m.company_id)));
      const { data: companies } = await supabase
        .from("companies")
        .select("id, name, trading_name")
        .in("id", ids);
      const nameById = new Map(
        (companies ?? []).map((c) => [c.id, c.trading_name || c.name]),
      );

      // Um toast por empresa (a mais recente de cada).
      const seen = new Set<string>();
      for (const m of fresh) {
        if (seen.has(m.company_id)) continue;
        seen.add(m.company_id);
        const company = nameById.get(m.company_id) || "Cliente";
        const preview = previewOf(m);
        const title = `Nova mensagem de ${company}`;

        toast.info(title, {
          description: preview || undefined,
          duration: 8000,
          action: {
            label: "Responder",
            onClick: () =>
              navigate("/vanguard/inbox", { state: { companyId: m.company_id } }),
          },
          actionButtonStyle: { backgroundColor: VANGUARD_RED, color: "#fff" },
        });

        showChatNotification({
          title,
          body: preview || undefined,
          tag: `vanguard-chat-${m.company_id}`,
          onClick: () =>
            navigate("/vanguard/inbox", { state: { companyId: m.company_id } }),
        });
      }
    })();
  }, [recent, isEligible, user?.id, navigate]);

  return null;
}
