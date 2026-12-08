/**
 * Versão CORE-scoped do `useInboxConversations` do Vanguard.
 *
 * Diferenças vs Vanguard:
 *   - Não usa `company_team_members` pra determinar quem é responsável
 *     (esse conceito não existe no CORE).
 *
 * BRL-348: o chat do CORE agora funciona como grupo — todo consultor/CS
 * interno participa de TODA conversa de cliente. A base de conversas é
 * portanto todas as companies com engagement CORE (a RLS de staff interno
 * já libera a leitura). Não depende mais de cs_user_id/chat_participants
 * pra decidir quem vê o quê.
 *
 * Mesma shape de retorno do hook Vanguard pra reusar os componentes de UI
 * (ConversationList, ConversationDetail, etc.) sem mudança.
 *
 * Filtros:
 *   - "mine"/"all": todas as conversas com engagement CORE (todos são membros)
 *   - "unread"    : idem com unread_count > 0
 *   - "concluded" : conversas onde fui participante mas saí (histórico legado);
 *                   últimas mensagens cap em created_at <= left_at
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { coreClient } from "@/integrations/supabase/core-client";
import { useAuthContext } from "@/contexts/AuthContext";

export type InboxFilter = "mine" | "all" | "unread" | "concluded";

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

interface CompanyRow {
  id: string;
  name: string;
  trading_name: string | null;
  logo_url: string | null;
  chat_recipient_user_id: string | null;
}

export function useCoreInboxConversations(
  filter: InboxFilter,
  searchTerm: string,
) {
  const { user, isStaff } = useAuthContext();

  // 1) BRL-348: no CORE o chat funciona como grupo — todo consultor/CS interno
  //    participa de TODA conversa de cliente. Então a base de conversas é
  //    TODAS as companies com engagement CORE (não só onde sou CS/participante).
  //    A RLS ("Internal staff can view all messages") já libera a leitura.
  const { data: coreCompanies = [] } = useQuery({
    queryKey: ["core-inbox-all-companies"],
    queryFn: async (): Promise<CompanyRow[]> => {
      const { data: engRows, error: engErr } = await coreClient
        .from("engagements")
        .select("company_id");
      if (engErr) throw engErr;
      const ids = Array.from(
        new Set((engRows ?? []).map((r) => r.company_id).filter(Boolean)),
      );
      if (ids.length === 0) return [];
      const { data: companies, error: compErr } = await supabase
        .from("companies")
        .select("id, name, trading_name, logo_url, chat_recipient_user_id")
        .in("id", ids);
      if (compErr) throw compErr;
      return (companies ?? []) as CompanyRow[];
    },
    enabled: isStaff && !!user?.id,
  });

  // 3) "Concluídos": empresas onde o user atual saiu do chat (left_at IS NOT NULL).
  //    Mantém o left_at por company pra capar mensagens depois.
  const { data: concludedRaw = [] } = useQuery({
    queryKey: ["core-inbox-concluded-companies", user?.id],
    queryFn: async (): Promise<Array<CompanyRow & { left_at: string }>> => {
      if (!user?.id) return [];
      // Pra cada (company_id, product='core'), pega o left_at MAIS RECENTE
      // entre as rows do user (suporta caso de entrar/sair várias vezes —
      // mostra o histórico até a última saída, antes de uma eventual
      // reentrada que coloque a empresa de volta em "mine").
      const { data: partRows, error } = await supabase
        .from("chat_participants")
        .select("company_id, left_at")
        .eq("user_id", user.id)
        .eq("product", "core")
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
      // Exclui empresas onde o user voltou (tem row ativa com left_at IS NULL)
      const { data: activeRows } = await supabase
        .from("chat_participants")
        .select("company_id")
        .eq("user_id", user.id)
        .eq("product", "core")
        .is("left_at", null);
      const activeSet = new Set(
        (activeRows ?? []).map((r) => r.company_id).filter((id): id is string => !!id),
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
        ...(c as CompanyRow),
        left_at: lastLeftByCompany.get(c.id)!,
      }));
    },
    enabled: !!user?.id && filter === "concluded",
  });

  // Decidir qual conjunto de companies usar conforme o filtro.
  // BRL-348: "mine"/"all"/"unread" convergem para todas as companies CORE
  // (todos são membros do grupo). "concluded" mantém o histórico de saídas.
  const activeCompanies =
    filter === "concluded" ? concludedRaw : coreCompanies;

  // 4) Mensagens + montagem das conversation previews
  const {
    data: allConversations = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      "core-inbox-conversations",
      filter,
      activeCompanies.map((c) => c.id),
    ],
    queryFn: async (): Promise<ConversationPreview[]> => {
      if (!activeCompanies.length) return [];

      const companyIds = activeCompanies.map((c) => c.id);

      const { data: messages, error } = await supabase
        .from("chat_messages")
        .select("*")
        .in("company_id", companyIds)
        .eq("product", "core")
        .order("created_at", { ascending: false });
      if (error) throw error;

      // BRL-348: leitura POR USUÁRIO. Busca os ids de mensagem que EU já li
      // pra contar unread por-usuário (não zera quando outro consultor lê).
      const { data: readIds } = await (
        supabase as unknown as {
          rpc: (
            fn: string,
            args: Record<string, unknown>,
          ) => Promise<{ data: string[] | null }>;
        }
      ).rpc("core_my_read_message_ids", { p_company_ids: companyIds });
      const myReadSet = new Set<string>(readIds ?? []);

      // Pra "concluded", precisa do left_at por company pra capar mensagens.
      const leftAtByCompany = new Map<string, string>();
      if (filter === "concluded") {
        for (const c of activeCompanies as Array<CompanyRow & { left_at?: string }>) {
          if (c.left_at) leftAtByCompany.set(c.id, c.left_at);
        }
      }

      const conversationMap = new Map<string, ConversationPreview>();

      for (const company of activeCompanies) {
        let companyMessages = (messages ?? []).filter(
          (m) => m.company_id === company.id,
        );
        // Histórico: só mensagens até left_at.
        if (filter === "concluded") {
          const cap = leftAtByCompany.get(company.id);
          if (cap) {
            companyMessages = companyMessages.filter(
              (m) => new Date(m.created_at).getTime() <= new Date(cap).getTime(),
            );
          }
        }
        if (companyMessages.length === 0) {
          // BRL-348: na aba "Todas", mostra TODOS os clientes do CORE mesmo
          // sem mensagem ainda — o consultor pode iniciar a conversa. Nos
          // outros filtros (Inbox/Não lidas), pula quem não tem mensagem.
          if (filter === "all") {
            conversationMap.set(company.id, {
              company_id: company.id,
              company_name: company.trading_name || company.name,
              company_logo: company.logo_url,
              last_message: "",
              last_message_at: "",
              sender_type: "system",
              unread_count: 0,
              chat_recipient_user_id: company.chat_recipient_user_id,
            });
          }
          continue;
        }
        const lastMessage = companyMessages[0];
        // Em "concluded" o user não está ativo — não conta unread.
        const unreadCount =
          filter === "concluded"
            ? 0
            : companyMessages.filter(
                (m) => m.sender_type === "client" && !myReadSet.has(m.id),
              ).length;

        // Show attachment label when message has no text content
        let lastMessageText = lastMessage?.content || "";
        if (!lastMessageText && lastMessage?.attachment_path) {
          const isImage = lastMessage.attachment_type?.startsWith("image/");
          const isAudio = lastMessage.attachment_type?.startsWith("audio/");
          lastMessageText = isImage
            ? "[Imagem]"
            : isAudio
              ? "[Áudio]"
              : "[Arquivo]";
        }

        conversationMap.set(company.id, {
          company_id: company.id,
          company_name: company.trading_name || company.name,
          company_logo: company.logo_url,
          last_message: lastMessageText,
          last_message_at: lastMessage?.created_at || new Date().toISOString(),
          sender_type: lastMessage?.sender_type || "system",
          unread_count: unreadCount,
          chat_recipient_user_id: company.chat_recipient_user_id,
        });
      }

      // Conversas sem mensagem (last_message_at vazio) vão pro fim.
      const ts = (s: string) => {
        const n = Date.parse(s);
        return Number.isNaN(n) ? 0 : n;
      };
      return Array.from(conversationMap.values()).sort(
        (a, b) => ts(b.last_message_at) - ts(a.last_message_at),
      );
    },
    enabled: activeCompanies.length > 0,
    // Rede de segurança do Realtime (useChatRealtimeSync), não o caminho
    // principal: o refetch de verdade vem do evento de INSERT em chat_messages.
    refetchInterval: 300_000,
  });

  // 5) Search + filter "unread"
  const filtered = allConversations.filter((c) => {
    if (
      searchTerm &&
      !c.company_name.toLowerCase().includes(searchTerm.toLowerCase())
    )
      return false;
    if (filter === "unread") return c.unread_count > 0;
    return true;
  });

  // Badge em todos os filtros = conversas não-lidas (semântica intuitiva).
  // "Concluídos" não tem unread (histórico read-only) — badge sempre 0.
  const unreadConversations = allConversations.filter((c) => c.unread_count > 0).length;
  const filterCounts: Record<InboxFilter, number> = {
    mine: unreadConversations,
    all: unreadConversations,
    unread: unreadConversations,
    concluded: 0,
  };

  return {
    conversations: filtered,
    filterCounts,
    isLoading,
    refetch,
  };
}
