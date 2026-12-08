-- Restaura o acesso de staff interno a qualquer chat de empresa.
--
-- Contexto: a migração 20260526...chat_participants_authoritative dropou o
-- bypass "Staff can manage messages" (FOR ALL via is_internal_staff) pra
-- impedir que consultor removido de uma empresa continuasse mandando mensagem.
-- Efeito colateral: passou a NÃO existir caminho de INSERT pra quem não é
-- chat_participant ativo da empresa. Resultado: admin (e qualquer staff fora
-- do time da empresa) abre o chat de um cliente e recebe 403 ao responder
-- (PostgREST → 403 no INSERT em chat_messages). "Admins can view all messages"
-- só cobre SELECT — não havia INSERT correspondente.
--
-- Decisão (2026-05-29): staff interno pode acessar e responder o chat de
-- QUALQUER empresa. Tradeoff aceito explicitamente: isso reabre o gate por
-- empresa — um consultor desvinculado de uma empresa (ainda staff interno
-- globalmente) volta a conseguir ler e enviar mensagens daquele cliente. O
-- capping histórico de "Concluídos" (created_at <= left_at) deixa de ser
-- garantido pelo RLS pra staff interno e passa a ser só client-side
-- (useStaffChatMessages aplica .lte('created_at', historicalLeftAt)).
--
-- Policies são OR — estas são aditivas. As policies de cliente
-- ("Clients can ...") e de participante continuam intactas; "Admins can view
-- all messages" vira redundante (admin é staff interno) mas é inofensiva.

-- SELECT: staff interno vê o thread de qualquer empresa (necessário pra
-- renderizar a conversa antes/depois de responder).
DROP POLICY IF EXISTS "Internal staff can view all messages" ON public.chat_messages;
CREATE POLICY "Internal staff can view all messages"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (public.is_internal_staff(auth.uid()));

-- INSERT: staff interno responde em qualquer empresa. Mantém o gate de
-- identidade (sender_id = auth.uid()) e de tipo (sender_type = 'staff').
DROP POLICY IF EXISTS "Internal staff can send messages" ON public.chat_messages;
CREATE POLICY "Internal staff can send messages"
  ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND sender_type = 'staff'
    AND public.is_internal_staff(auth.uid())
  );

-- UPDATE: staff interno marca mensagens do cliente como lidas em qualquer
-- empresa (markAsRead do useStaffChatMessages faz UPDATE direto).
DROP POLICY IF EXISTS "Internal staff can mark messages as read" ON public.chat_messages;
CREATE POLICY "Internal staff can mark messages as read"
  ON public.chat_messages FOR UPDATE TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));
