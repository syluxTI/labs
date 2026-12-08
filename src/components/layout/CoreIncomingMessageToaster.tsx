/**
 * BRL-348 — aviso AO VIVO de mensagem nova pro staff do CORE.
 *
 * Montado no ROOT do app (App.tsx), roda em QUALQUER página — o consultor/CS
 * recebe a notificação de mensagem de cliente mesmo estando no Hub ou em outro
 * produto, sem precisar estar com o CORE aberto. Dispara um toast + som +
 * (quando a aba está fora de foco e a permissão foi concedida) a notificação
 * NATIVA do navegador. Também pede a permissão nativa ao staff (via
 * useRequestBrowserNotifications). Quando a mensagem menciona o próprio
 * usuário, o toast é destacado ("mencionou você").
 *
 * Complementa o `CoreNewMessagesNotice` (resumo ao entrar no CORE) e os badges
 * passivos (aba do navegador/sidebar/tab de produto). Sem Realtime — polling 10s.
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

interface ProbeMsg {
  id: string;
  company_id: string;
  content: string | null;
  created_at: string;
  mentions: string[] | null;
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

export function CoreIncomingMessageToaster() {
  const { user, isStaff, role } = useAuthContext();
  const navigate = useNavigate();

  // BRL-349: o admin acessa o inbox do CORE mas NÃO recebe notificações de
  // chat (toast/som/nativa). Só CS/consultor (staff que atende) é notificado.
  const canNotify = isStaff && role !== "admin";

  // Pede a permissão nativa do navegador ao staff notificável (em qualquer
  // página, já que este componente é global). A nativa só dispara com permissão.
  useRequestBrowserNotifications(canNotify);

  // Cursor = created_at da mensagem de cliente mais recente já "vista". Só
  // avisa o que chegar DEPOIS do primeiro carregamento (não retoasta histórico).
  const cursorRef = useRef<string | null>(null);
  const readyRef = useRef(false);

  const { data: recent = [] } = useQuery({
    queryKey: ["core-incoming-probe", user?.id],
    queryFn: async (): Promise<ProbeMsg[]> => {
      const { data, error } = await supabase
        .from("chat_messages")
        .select(
          "id, company_id, content, created_at, mentions, attachment_path, attachment_type",
        )
        .eq("product", "core")
        .eq("sender_type", "client")
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return (data ?? []) as unknown as ProbeMsg[];
    },
    enabled: canNotify && !!user?.id,
    // Rede de segurança do Realtime (useChatRealtimeSync), não o caminho
    // principal: o refetch de verdade vem do evento de INSERT em chat_messages.
    refetchInterval: 300_000,
    // CRÍTICO: mantém o polling mesmo com a aba em segundo plano — é
    // justamente aí (aba sem foco) que a notificação nativa deve aparecer.
    // Sem isso o TanStack Query pausa o refetch quando a aba perde o foco.
    refetchIntervalInBackground: true,
  });

  useEffect(() => {
    if (!canNotify || !user?.id || recent.length === 0) return;

    const newest = recent[0].created_at;

    // Primeiro carregamento: fixa o cursor sem avisar nada do que já existe.
    if (!readyRef.current) {
      cursorRef.current = newest;
      readyRef.current = true;
      return;
    }

    const cursor = cursorRef.current;
    if (!cursor || newest <= cursor) return;

    const fresh = recent.filter((m) => m.created_at > cursor);
    cursorRef.current = newest;
    if (fresh.length === 0) return;

    // Som de notificação (uma vez por lote de mensagens novas).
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

      // Um toast por empresa (a mais recente de cada), destacando menção.
      const seen = new Set<string>();
      for (const m of fresh) {
        if (seen.has(m.company_id)) continue;
        seen.add(m.company_id);
        const company = nameById.get(m.company_id) || "Cliente";
        const mentioned = (m.mentions ?? []).includes(user.id);
        const preview = previewOf(m);
        const title = mentioned
          ? `${company} mencionou você`
          : `Nova mensagem de ${company}`;

        // Toast do site (mantido).
        const fire = mentioned ? toast.warning : toast.info;
        fire(title, {
          description: preview || undefined,
          duration: 8000,
          action: {
            label: "Abrir",
            onClick: () => navigate("/core/inbox"),
          },
        });

        // Notificação NATIVA do navegador — só quando a aba está fora de foco
        // (senão o toast já basta). Requer permissão concedida.
        showChatNotification({
          title,
          body: preview || undefined,
          tag: `core-chat-${m.company_id}`,
          onClick: () => navigate("/core/inbox"),
        });
      }
    })();
  }, [recent, canNotify, user?.id, navigate]);

  return null;
}
