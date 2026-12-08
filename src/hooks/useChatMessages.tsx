import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

/**
 * Scope das mensagens por produto. Toda chamada de chat (cliente envia,
 * staff envia, inbox lista, badge conta) precisa passar `product` pra
 * que threads de Vanguard e CORE fiquem isoladas — mesmo quando
 * compartilham a mesma `company_id` (mesma empresa em dois produtos).
 */
export type ChatProduct = "vanguard" | "core";

export interface ChatMessage {
  id: string;
  company_id: string;
  sender_id: string;
  sender_type: 'client' | 'staff';
  content: string | null;
  is_read: boolean;
  created_at: string;
  read_at?: string | null;
  first_staff_response_at?: string | null;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_type?: string | null;
  attachment_size?: number | null;
  /** BRL-348: setado quando o autor editou a mensagem (marca "editada"). */
  edited_at?: string | null;
  /** BRL-348: id da mensagem citada (reply/quote), null se não for resposta. */
  reply_to_id?: string | null;
  /** BRL-348: user_ids mencionados (@) na mensagem. */
  mentions?: string[] | null;
  /** BRL-348 (CORE): true quando o usuário logado já leu esta mensagem
   * (via chat_message_reads). Leitura por-usuário — só populado no CORE. */
  read_by_me?: boolean;
  /** BRL-349: soft-delete. Cada lado só apaga a própria mensagem. Cliente
   * apaga → some pro cliente ("Você apagou") mas a equipe vê "Apagado pelo
   * cliente" + conteúdo. Equipe apaga → some pro cliente (RLS), a equipe vê
   * riscado "Apagada pela equipe". Quem apagou = sender_type da mensagem. */
  deleted_at?: string | null;
  deleted_by?: string | null;
  sender?: {
    full_name: string | null;
    email: string;
    avatar_url: string | null;
  };
}

export interface SendMessageParams {
  content?: string;
  attachment?: {
    path: string;
    name: string;
    type: string;
    size: number;
  };
  /** BRL-348: mensagem que está sendo respondida (quote). */
  replyToId?: string | null;
  /** BRL-348: user_ids mencionados no conteúdo. */
  mentions?: string[];
}

/** BRL-348: colunas novas de `chat_messages` (edited_at/reply_to_id/mentions)
 * ainda não estão no types.ts gerado. Este helper tipa os payloads de
 * insert/update sem precisar regerar o arquivo inteiro; o cast fica isolado
 * aqui (mesmo espírito do `as unknown as` usado no RPC de mark-as-read). */
type ChatMessageWrite = Record<string, unknown>;

// Hook for client chat (auto uses their company). Recebe `product` pra
// que mensagens de Vanguard e CORE fiquem em threads separadas mesmo
// quando o cliente está nos dois produtos.
export function useClientChatMessages(product: ChatProduct) {
  const { user, company } = useAuthContext();
  const queryClient = useQueryClient();

  const messagesQuery = useQuery({
    queryKey: ['chat-messages', company?.id, product],
    queryFn: async () => {
      if (!company?.id) return [];

      const { data, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('company_id', company.id)
        .eq('product', product)
        .order('created_at', { ascending: true });

      if (error) throw error;

      // Fetch sender profiles
      const senderIds = [...new Set(data.map(m => m.sender_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url')
        .in('id', senderIds);

      return data.map(msg => ({
        ...msg,
        sender_type: msg.sender_type as 'client' | 'staff',
        sender: profiles?.find(p => p.id === msg.sender_id),
      })) as ChatMessage[];
    },
    enabled: !!company?.id,
    // O gatilho real é o <ChatRealtimeSync /> (invalida ["chat-messages"] no
    // INSERT/UPDATE de chat_messages). Este intervalo é só rede de segurança
    // pra quando o websocket cai calado — por isso 30s, e não 5s: a 5s cada
    // aba de cliente aberta sozinha gerava 12 req/min pra sempre.
    refetchInterval: 30_000,
  });

  const sendMessageMutation = useMutation({
    mutationFn: async (params: SendMessageParams) => {
      if (!company?.id || !user?.id) throw new Error('Missing company or user');

      const insertPayload: ChatMessageWrite = {
        company_id: company.id,
        sender_id: user.id,
        sender_type: 'client',
        product,
        content: params.content || null,
        reply_to_id: params.replyToId || null,
        mentions: params.mentions || [],
        attachment_path: params.attachment?.path || null,
        attachment_name: params.attachment?.name || null,
        attachment_type: params.attachment?.type || null,
        attachment_size: params.attachment?.size || null,
      };

      const { data, error } = await supabase
        .from('chat_messages')
        .insert(insertPayload as never)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', company?.id, product] });
    },
  });

  // BRL-348: editar a própria mensagem (autor edita a qualquer momento).
  // O trigger `chat_messages_guard_edit` no banco garante "só o autor" e
  // carimba edited_at; a policy "Clients can edit own messages" libera o
  // UPDATE do cliente na própria mensagem.
  const editMessageMutation = useMutation({
    mutationFn: async ({ id, content, mentions }: { id: string; content: string; mentions?: string[] }) => {
      const updatePayload: ChatMessageWrite = { content, mentions: mentions || [] };
      const { error } = await supabase
        .from('chat_messages')
        .update(updatePayload as never)
        .eq('id', id)
        .eq('sender_id', user?.id ?? '');
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', company?.id, product] });
    },
  });

  // BRL-349: apagar a PRÓPRIA mensagem (cliente). Soft-delete: some da lista do
  // cliente (vira placeholder "Você apagou"); a equipe continua vendo o conteúdo
  // marcado "Apagado pelo cliente". Só a própria (sender_id = eu).
  const deleteMessageMutation = useMutation({
    mutationFn: async (id: string) => {
      const payload: ChatMessageWrite = {
        deleted_at: new Date().toISOString(),
        deleted_by: user?.id ?? null,
      };
      const { error } = await supabase
        .from('chat_messages')
        .update(payload as never)
        .eq('id', id)
        .eq('sender_id', user?.id ?? '');
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', company?.id, product] });
    },
  });

  // Mark messages as read. UPDATE direto cai no RLS (só staff pode editar
  // chat_messages), então usa RPC SECURITY DEFINER que checa company
  // ownership e seta is_read=true só nas mensagens de staff da company.
  const markAsReadMutation = useMutation({
    mutationFn: async () => {
      if (!company?.id || !user?.id) return;

      await (supabase as unknown as {
        rpc: (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ error: { message: string } | null }>;
      }).rpc('mark_chat_messages_read_for_client', {
        p_company_id: company.id,
        p_product: product,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', company?.id, product] });
    },
  });

  const unreadCount = messagesQuery.data?.filter(m => m.sender_type === 'staff' && !m.is_read).length || 0;

  return {
    messages: messagesQuery.data || [],
    isLoading: messagesQuery.isLoading,
    sendMessage: sendMessageMutation.mutateAsync,
    editMessage: editMessageMutation.mutateAsync,
    deleteMessage: deleteMessageMutation.mutateAsync,
    markAsRead: markAsReadMutation.mutate,
    unreadCount,
  };
}

// Hook for staff to view/send messages for a specific company. Scoped
// por produto pra que o inbox CORE não veja threads do Vanguard e
// vice-versa.
//
// Quando o staff é **participante histórico** (existe row em
// chat_participants com left_at IS NOT NULL e sem row ativa pra essa
// company+product), as mensagens visíveis são capadas em
// `created_at <= left_at`. RLS já garante isso defensivamente
// ("Past chat participants can view history"), mas filtrar no hook evita
// fetches que voltam vazios e reflete corretamente na UI.
export function useStaffChatMessages(
  companyId: string | undefined,
  product: ChatProduct,
) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();

  // Detecta participação histórica do user pra essa company+product.
  // Retorna left_at da última saída se não houver participação ativa, ou
  // null se o user é ativo (ou não-participante, ou admin).
  const historicalLeftAtQuery = useQuery({
    queryKey: ['chat-historical-left-at', companyId, product, user?.id],
    queryFn: async (): Promise<string | null> => {
      if (!companyId || !user?.id) return null;
      const { data: active } = await supabase
        .from('chat_participants')
        .select('id')
        .eq('company_id', companyId)
        .eq('product', product)
        .eq('user_id', user.id)
        .is('left_at', null)
        .maybeSingle();
      if (active) return null; // user é ativo, vê tudo
      const { data: historical } = await supabase
        .from('chat_participants')
        .select('left_at')
        .eq('company_id', companyId)
        .eq('product', product)
        .eq('user_id', user.id)
        .not('left_at', 'is', null)
        .order('left_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      return historical?.left_at ?? null;
    },
    enabled: !!companyId && !!user?.id && product !== "vanguard",
  });
  const historicalLeftAt = product === "vanguard" ? null : (historicalLeftAtQuery.data ?? null);
  const isHistorical = historicalLeftAt !== null;

  const messagesQuery = useQuery({
    queryKey: ['chat-messages', companyId, product, historicalLeftAt],
    queryFn: async () => {
      if (!companyId) return [];

      let query = supabase
        .from('chat_messages')
        .select('*')
        .eq('company_id', companyId)
        .eq('product', product)
        .order('created_at', { ascending: true });
      if (historicalLeftAt) {
        query = query.lte('created_at', historicalLeftAt);
      }
      const { data, error } = await query;

      if (error) throw error;

      // Fetch sender profiles
      const senderIds = [...new Set(data.map(m => m.sender_id))];
      if (senderIds.length === 0) return [];

      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url')
        .in('id', senderIds);

      // BRL-348 (CORE): leitura por-usuário. Busca os ids que EU já li nessa
      // company pra marcar read_by_me em cada mensagem (o badge/divisor usa
      // isso em vez do is_read compartilhado).
      let myReadIds = new Set<string>();
      if (product === 'core') {
        const { data: readIds } = await (
          supabase as unknown as {
            rpc: (
              fn: string,
              args: Record<string, unknown>,
            ) => Promise<{ data: string[] | null }>;
          }
        ).rpc('core_my_read_message_ids', { p_company_ids: [companyId] });
        myReadIds = new Set(readIds ?? []);
      }

      return data.map(msg => ({
        ...msg,
        sender_type: msg.sender_type as 'client' | 'staff',
        sender: profiles?.find(p => p.id === msg.sender_id),
        read_by_me: product === 'core' ? myReadIds.has(msg.id) : undefined,
      })) as ChatMessage[];
    },
    enabled: !!companyId,
    // Idem: realtime é o gatilho, o polling é só fallback (ver
    // useChatRealtimeSync).
    refetchInterval: 30_000,
  });

  const sendMessageMutation = useMutation({
    mutationFn: async (params: SendMessageParams) => {
      if (!companyId || !user?.id) throw new Error('Missing company or user');

      const insertPayload: ChatMessageWrite = {
        company_id: companyId,
        sender_id: user.id,
        sender_type: 'staff',
        product,
        content: params.content || null,
        reply_to_id: params.replyToId || null,
        mentions: params.mentions || [],
        attachment_path: params.attachment?.path || null,
        attachment_name: params.attachment?.name || null,
        attachment_type: params.attachment?.type || null,
        attachment_size: params.attachment?.size || null,
      };

      const { data, error } = await supabase
        .from('chat_messages')
        .insert(insertPayload as never)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', companyId, product] });
      queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['core-inbox-conversations'] });
      // Staff respondeu = consumiu mensagem do cliente; zera badges imediatos
      queryClient.invalidateQueries({ queryKey: ['unread-messages-count'] });
      queryClient.invalidateQueries({ queryKey: ['unread-company-chats'] });
      queryClient.invalidateQueries({ queryKey: ['core-unread-company-chats'] });
    },
  });

  // BRL-348: editar a própria mensagem do staff. O trigger
  // `chat_messages_guard_edit` bloqueia editar conteúdo de outro autor
  // (a RLS de staff interno é ampla demais) e carimba edited_at.
  const editMessageMutation = useMutation({
    mutationFn: async ({ id, content, mentions }: { id: string; content: string; mentions?: string[] }) => {
      const updatePayload: ChatMessageWrite = { content, mentions: mentions || [] };
      const { error } = await supabase
        .from('chat_messages')
        .update(updatePayload as never)
        .eq('id', id)
        .eq('sender_id', user?.id ?? '');
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', companyId, product] });
    },
  });

  // BRL-349: apagar a PRÓPRIA mensagem do staff. Soft-delete: some pro cliente
  // (RLS esconde staff-deleted do cliente); a equipe continua vendo riscado
  // "Apagada pela equipe". Só a própria (sender_id = eu).
  const deleteMessageMutation = useMutation({
    mutationFn: async (id: string) => {
      const payload: ChatMessageWrite = {
        deleted_at: new Date().toISOString(),
        deleted_by: user?.id ?? null,
      };
      const { error } = await supabase
        .from('chat_messages')
        .update(payload as never)
        .eq('id', id)
        .eq('sender_id', user?.id ?? '');
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', companyId, product] });
    },
  });

  // Mark messages as read (staff reading client messages)
  const markAsReadMutation = useMutation({
    mutationFn: async () => {
      if (!companyId) return;

      // is_read compartilhado: continua servindo o indicador "Visto em" do
      // cliente (basta 1 staff ver).
      await supabase
        .from('chat_messages')
        .update({ is_read: true })
        .eq('company_id', companyId)
        .eq('product', product)
        .eq('sender_type', 'client')
        .eq('is_read', false);

      // BRL-348 (CORE): registra a leitura POR USUÁRIO. Assim, quando este
      // consultor lê, o badge/notificação dos OUTROS staff não zera.
      if (product === 'core') {
        await (
          supabase as unknown as {
            rpc: (
              fn: string,
              args: Record<string, unknown>,
            ) => Promise<{ error: { message: string } | null }>;
          }
        ).rpc('mark_core_chat_read', { p_company_id: companyId });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-messages', companyId, product] });
      // Badges no sidebar do consultor (Vanguard) + CORE + filterCounts do Inbox.
      // Invalidar mesmo as keys do "outro produto" é seguro (no-op se inexistente).
      queryClient.invalidateQueries({ queryKey: ['unread-messages-count'] });
      queryClient.invalidateQueries({ queryKey: ['unread-company-chats'] });
      queryClient.invalidateQueries({ queryKey: ['core-unread-company-chats'] });
      queryClient.invalidateQueries({ queryKey: ['inbox-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['core-inbox-conversations'] });
    },
  });

  // BRL-348: no CORE a contagem é por-usuário (read_by_me); no Vanguard segue
  // o is_read compartilhado.
  const unreadCount = messagesQuery.data?.filter(m =>
    m.sender_type === 'client' && (product === 'core' ? !m.read_by_me : !m.is_read),
  ).length || 0;

  return {
    messages: messagesQuery.data || [],
    isLoading: messagesQuery.isLoading,
    sendMessage: sendMessageMutation.mutateAsync,
    editMessage: editMessageMutation.mutateAsync,
    deleteMessage: deleteMessageMutation.mutateAsync,
    markAsRead: markAsReadMutation.mutate,
    unreadCount,
    /** True quando o staff é participante histórico — vê só mensagens
     * <= left_at e não deve poder responder. */
    isHistorical,
    /** Timestamp do left_at quando histórico, null caso contrário. */
    historicalLeftAt,
  };
}

// Hook to get companies with unread messages for staff (for notification).
// Scoped por produto pra que o badge de cada produto conte só suas threads.
export function useUnreadCompanyChats(product: ChatProduct = "vanguard") {
  const { isStaff, user } = useAuthContext();

  return useQuery({
    queryKey: ['unread-company-chats', user?.id, product],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('chat_messages')
        .select('company_id')
        .eq('product', product)
        .eq('sender_type', 'client')
        .eq('is_read', false);

      if (error) throw error;

      const companyIds = [...new Set(data.map(m => m.company_id))];
      return companyIds;
    },
    enabled: isStaff,
    refetchInterval: 10000,
  });
}

// Hook to get chat recipient for a company
export function useChatRecipient(companyId: string | undefined) {
  return useQuery({
    queryKey: ['chat-recipient', companyId],
    queryFn: async () => {
      if (!companyId) return null;

      // First try to get configured chat recipient
      const { data: company, error } = await supabase
        .from('companies')
        .select('chat_recipient_user_id')
        .eq('id', companyId)
        .single();

      if (error) throw error;

      // If has configured recipient, get their profile
      if (company.chat_recipient_user_id) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('id, full_name, email, avatar_url')
          .eq('id', company.chat_recipient_user_id)
          .maybeSingle();

        if (profile) return profile;
      }

      // Fallback: get primary team member (consultant or cs)
      const { data: teamMember } = await supabase
        .from('company_team_members')
        .select('user_id, role')
        .eq('company_id', companyId)
        .in('role', ['consultant', 'cs'])
        .order('is_primary', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (teamMember?.user_id) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('id, full_name, email, avatar_url')
          .eq('id', teamMember.user_id)
          .maybeSingle();

        return profile;
      }

      return null;
    },
    enabled: !!companyId,
  });
}

// Hook to update chat recipient
export function useUpdateChatRecipient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ companyId, userId }: { companyId: string; userId: string | null }) => {
      const { error } = await supabase
        .from('companies')
        .update({ chat_recipient_user_id: userId })
        .eq('id', companyId);

      if (error) throw error;
    },
    onSuccess: (_, { companyId }) => {
      queryClient.invalidateQueries({ queryKey: ['chat-recipient', companyId] });
      queryClient.invalidateQueries({ queryKey: ['company-details', companyId] });
    },
  });
}
