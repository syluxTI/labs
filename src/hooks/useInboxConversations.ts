import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

/**
 * Inbox do Vanguard. O chat com o cliente é da EQUIPE: todo consultor/CS vê
 * toda conversa (a RLS "Internal staff can view all messages" sempre deixou;
 * o escopo era só do front). Trocar o consultor principal não tira mais a
 * conversa de quem estava falando com o cliente.
 *
 * Filtros:
 *   - "all"/"unread": todas as conversas do Vanguard;
 *   - "mine" (Inbox): as da minha carteira + onde fui marcado no chat;
 *   - "sem_cs": não lidas de empresa sem CS (fila para se atribuir);
 *   - "concluded": conversas de onde saí (histórico até o left_at).
 *
 * As previews vêm da RPC `vanguard_chat_inbox` (uma linha por empresa) — com
 * todas as empresas, buscar todas as mensagens esbarraria no limite de 1000
 * linhas do PostgREST.
 */

export type InboxFilter = "mine" | "all" | "unread" | "concluded" | "sem_cs";

export interface ConversationPreview {
  company_id: string;
  company_name: string;
  company_logo: string | null;
  last_message: string;
  last_message_at: string;
  sender_type: string;
  unread_count: number;
  chat_recipient_user_id: string | null;
}

export function useInboxConversations(filter: InboxFilter, searchTerm: string) {
  const { user } = useAuthContext();

  // Empresas "minhas" (filtro Inbox): carteira + marcado no chat do Vanguard.
  const { data: linkedCompanyIds = [] } = useQuery({
    queryKey: ["inbox-linked-companies", user?.id],
    queryFn: async (): Promise<string[]> => {
      if (!user?.id) return [];
      const [{ data: team, error: teamError }, { data: participants }] = await Promise.all([
        supabase.from("company_team_members").select("company_id").eq("user_id", user.id),
        // Só Vanguard — não puxa threads CORE.
        supabase
          .from("chat_participants")
          .select("company_id")
          .eq("user_id", user.id)
          .eq("product", "vanguard")
          .is("left_at", null),
      ]);
      if (teamError) throw teamError;
      return [
        ...new Set(
          [...(team ?? []), ...(participants ?? [])]
            .map((r) => r.company_id)
            .filter((id): id is string => !!id),
        ),
      ];
    },
    enabled: !!user?.id,
  });

  // Concluded: empresas onde o user saiu do chat (chat_participants.left_at IS NOT NULL).
  // Mantém o left_at por company pra capar mensagens.
  const { data: concludedRaw = [] } = useQuery({
    queryKey: ["inbox-concluded-companies", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const { data: partRows, error } = await supabase
        .from("chat_participants")
        .select("company_id, left_at")
        .eq("user_id", user.id)
        .eq("product", "vanguard")
        .not("left_at", "is", null)
        .order("left_at", { ascending: false });
      if (error) throw error;
      const lastLeftByCompany = new Map<string, string>();
      for (const r of partRows ?? []) {
        if (!r.company_id || !r.left_at) continue;
        if (!lastLeftByCompany.has(r.company_id)) {
          lastLeftByCompany.set(r.company_id, r.left_at);
        }
      }
      // Exclui empresas onde o user voltou (tem row ativa).
      const { data: activeRows } = await supabase
        .from("chat_participants")
        .select("company_id")
        .eq("user_id", user.id)
        .eq("product", "vanguard")
        .is("left_at", null);
      const activeSet = new Set(
        (activeRows ?? [])
          .map((r) => r.company_id)
          .filter((id): id is string => !!id),
      );
      const ids = Array.from(lastLeftByCompany.keys()).filter(
        (id) => !activeSet.has(id),
      );
      if (ids.length === 0) return [];
      const { data: companies } = await supabase
        .from("companies")
        .select("id, name, trading_name, logo_url, chat_recipient_user_id")
        .in("id", ids);
      return (companies ?? []).map((c) => ({
        ...c,
        left_at: lastLeftByCompany.get(c.id)!,
      }));
    },
    enabled: !!user?.id && filter === "concluded",
  });

  // BRL-349: "Mensagem de clientes sem Cs" — empresas com mensagem de cliente
  // não-lida e SEM CS responsável (sem row role='cs' em company_team_members).
  // Qualquer CS pode ver e se atribuir. Não é grupo: é uma fila de não-atribuídos.
  const { data: semCsRaw = [] } = useQuery({
    queryKey: ["inbox-sem-cs-companies"],
    queryFn: async () => {
      const { data: msgs } = await supabase
        .from("chat_messages")
        .select("company_id")
        .eq("product", "vanguard")
        .eq("sender_type", "client")
        .eq("is_read", false);
      const withUnread = [
        ...new Set((msgs ?? []).map((m) => m.company_id).filter(Boolean)),
      ] as string[];
      if (withUnread.length === 0) return [];
      const { data: csRows } = await supabase
        .from("company_team_members")
        .select("company_id")
        .eq("role", "cs");
      const hasCs = new Set((csRows ?? []).map((r) => r.company_id));
      const unassignedIds = withUnread.filter((id) => !hasCs.has(id));
      if (unassignedIds.length === 0) return [];
      const { data: companies } = await supabase
        .from("companies")
        .select("id, name, trading_name, logo_url, chat_recipient_user_id")
        .in("id", unassignedIds);
      return companies ?? [];
    },
    enabled: !!user?.id && filter === "sem_cs",
    refetchInterval: 10000,
  });

  // Todas as conversas (uma linha por empresa). Os filtros saem daqui.
  const {
    data: everyConversation = [],
    isLoading: loadingAll,
    refetch: refetchAll,
  } = useQuery({
    queryKey: ["inbox-conversations", "vanguard-all"],
    queryFn: async (): Promise<ConversationPreview[]> => {
      // RPC nova, ainda fora dos tipos gerados do Supabase.
      const { data, error } = await (
        supabase as unknown as {
          rpc: (fn: string) => Promise<{ data: InboxRow[] | null; error: Error | null }>;
        }
      ).rpc("vanguard_chat_inbox");
      if (error) throw error;
      return (data ?? [])
        .map(paraPreview)
        .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
    },
    enabled: !!user?.id,
    refetchInterval: 10000,
  });

  // "Concluídos": histórico até a saída — mensagens capadas no left_at.
  const {
    data: concludedConversations = [],
    isLoading: loadingConcluded,
    refetch: refetchConcluded,
  } = useQuery({
    queryKey: ["inbox-conversations", "concluded", concludedRaw.map((c) => c.id)],
    queryFn: async (): Promise<ConversationPreview[]> => {
      const companyIds = concludedRaw.map((c) => c.id);
      const { data: messages, error } = await supabase
        .from("chat_messages")
        .select("*")
        .in("company_id", companyIds)
        .eq("product", "vanguard")
        .order("created_at", { ascending: false });
      if (error) throw error;

      const conversations: ConversationPreview[] = [];
      for (const company of concludedRaw) {
        const cap = new Date(company.left_at).getTime();
        const companyMessages = (messages || []).filter(
          (m) => m.company_id === company.id && new Date(m.created_at).getTime() <= cap,
        );
        if (companyMessages.length === 0) continue;
        const lastMessage = companyMessages[0];
        conversations.push({
          company_id: company.id,
          company_name: company.trading_name || company.name,
          company_logo: company.logo_url,
          last_message: textoDaMensagem(lastMessage),
          last_message_at: lastMessage.created_at,
          sender_type: lastMessage.sender_type || "system",
          unread_count: 0,
          chat_recipient_user_id: company.chat_recipient_user_id,
        });
      }
      return conversations.sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
    },
    enabled: filter === "concluded" && concludedRaw.length > 0,
  });

  const mineIds = new Set(linkedCompanyIds);
  const semCsIds = new Set(semCsRaw.map((c) => c.id));
  const allConversations =
    filter === "concluded"
      ? concludedConversations
      : filter === "mine"
        ? everyConversation.filter((c) => mineIds.has(c.company_id))
        : filter === "sem_cs"
          ? everyConversation.filter((c) => semCsIds.has(c.company_id))
          : everyConversation;
  const isLoading = filter === "concluded" ? loadingConcluded : loadingAll;
  const refetch = filter === "concluded" ? refetchConcluded : refetchAll;

  // Apply filters
  const filtered = allConversations.filter((c) => {
    // Search filter
    if (
      searchTerm &&
      !c.company_name.toLowerCase().includes(searchTerm.toLowerCase())
    )
      return false;

    switch (filter) {
      case "unread":
        return c.unread_count > 0;
      case "concluded":
      case "mine":
      case "all":
      default:
        return true;
    }
  });

  // Badges = conversas com mensagem não lida: as minhas no "Inbox", as da
  // equipe toda em "Todas"/"Não lidas". "Concluídos" é histórico — sempre 0.
  const unreadConversations = everyConversation.filter((c) => c.unread_count > 0);
  const filterCounts: Record<InboxFilter, number> = {
    mine: unreadConversations.filter((c) => mineIds.has(c.company_id)).length,
    all: unreadConversations.length,
    unread: unreadConversations.length,
    concluded: 0,
    // Badge preciso (mesmo com a aba inativa) vem do useUnassignedClientsCount
    // no ConsultorInbox; aqui só reflete quando a aba está ativa.
    sem_cs: filter === "sem_cs" ? allConversations.length : 0,
  };

  return {
    conversations: filtered,
    filterCounts,
    isLoading,
    refetch,
  };
}

/** Linha da RPC `vanguard_chat_inbox`. */
interface InboxRow {
  company_id: string;
  company_name: string | null;
  company_logo: string | null;
  chat_recipient_user_id: string | null;
  last_content: string | null;
  last_attachment_path: string | null;
  last_attachment_type: string | null;
  last_sender_type: string | null;
  last_created_at: string;
  unread_count: number;
}

/** Texto da prévia: o conteúdo, ou o tipo do anexo quando não há texto. */
function textoDaMensagem(m: {
  content: string | null;
  attachment_path: string | null;
  attachment_type: string | null;
}): string {
  if (m.content) return m.content;
  if (!m.attachment_path) return "";
  if (m.attachment_type?.startsWith("image/")) return "[Imagem]";
  if (m.attachment_type?.startsWith("audio/")) return "[Audio]";
  return "[Arquivo]";
}

export function paraPreview(row: InboxRow): ConversationPreview {
  return {
    company_id: row.company_id,
    company_name: row.company_name || "Empresa",
    company_logo: row.company_logo,
    last_message: textoDaMensagem({
      content: row.last_content,
      attachment_path: row.last_attachment_path,
      attachment_type: row.last_attachment_type,
    }),
    last_message_at: row.last_created_at,
    sender_type: row.last_sender_type || "system",
    unread_count: row.unread_count,
    chat_recipient_user_id: row.chat_recipient_user_id,
  };
}
