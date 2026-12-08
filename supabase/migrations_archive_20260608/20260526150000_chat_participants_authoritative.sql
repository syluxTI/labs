-- chat_participants vira fonte única de verdade de quem acessa cada chat.
--
-- Problema corrigido: consultor removido (left_at IS NOT NULL) continuava
-- enviando mensagens e qualquer staff via threads de qualquer cliente. Causa:
-- policy "Staff can manage messages" usava is_internal_staff(auth.uid())
-- como bypass FOR ALL, sobrescrevendo a policy "Chat participants can send
-- messages" que já restringia INSERT por participation. Policies são OR.
--
-- Estratégia:
--   1. Backfill: garante que cs_user_id de engagements CORE e CSs de team
--      members Vanguard com chats existentes estejam em chat_participants
--      ativos. Sem isso, dropar o bypass desconecta ~13 das 17 empresas
--      que hoje operam puramente pelo bypass.
--   2. Trigger: ao criar/atualizar engagement.cs_user_id, garante row em
--      chat_participants pro novo CS. Idempotente — usa partial unique
--      idx_chat_participants_active pra evitar duplicatas.
--   3. Drop a policy permissiva. Substitui por:
--      a. SELECT pra participantes históricos (left_at IS NOT NULL) ver
--         mensagens até o left_at. Permite a aba "Concluídos".
--      b. SELECT pra admins (audit).
--      c. UPDATE pra participantes ativos (mark as read).
--   4. INSERT já restrito por "Chat participants can send messages" — só
--      participation ativa (left_at IS NULL) insere.

-- ─────────────────────── Backfill ───────────────────────

-- CORE: cs_user_id de cada engagement com chats existentes.
INSERT INTO public.chat_participants (company_id, user_id, role, product)
SELECT DISTINCT e.company_id, e.cs_user_id, 'consultant', 'core'
FROM core.engagements e
WHERE e.cs_user_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.chat_messages m
    WHERE m.company_id = e.company_id AND m.product = 'core'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.chat_participants cp
    WHERE cp.company_id = e.company_id
      AND cp.user_id = e.cs_user_id
      AND cp.product = 'core'
      AND cp.left_at IS NULL
  );

-- Vanguard: todos os company_team_members vinculados (role consultant ou cs)
-- de empresas com chats Vanguard existentes. company_team_members não tem
-- left_at — vinculação é considerada ativa enquanto a row existir.
INSERT INTO public.chat_participants (company_id, user_id, role, product)
SELECT DISTINCT ctm.company_id, ctm.user_id, 'consultant', 'vanguard'
FROM public.company_team_members ctm
WHERE ctm.role IN ('consultant', 'cs')
  AND EXISTS (
    SELECT 1 FROM public.chat_messages m
    WHERE m.company_id = ctm.company_id AND m.product = 'vanguard'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.chat_participants cp
    WHERE cp.company_id = ctm.company_id
      AND cp.user_id = ctm.user_id
      AND cp.product = 'vanguard'
      AND cp.left_at IS NULL
  );

-- ─────────────────────── Trigger: CS auto-participation ───────────────────────

CREATE OR REPLACE FUNCTION public.ensure_cs_in_chat_participants()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Garante que cs_user_id atual está em chat_participants ativo. Não faz
  -- nada quando cs_user_id é NULL ou quando já existe row ativa. Usa
  -- INSERT ... SELECT ... WHERE NOT EXISTS porque ON CONFLICT em partial
  -- unique indexes (idx_chat_participants_active) requer especificar
  -- predicate — NOT EXISTS é mais simples e funcionalmente equivalente.
  IF NEW.cs_user_id IS NOT NULL THEN
    INSERT INTO public.chat_participants (company_id, user_id, role, product)
    SELECT NEW.company_id, NEW.cs_user_id, 'consultant', 'core'
    WHERE NOT EXISTS (
      SELECT 1 FROM public.chat_participants cp
      WHERE cp.company_id = NEW.company_id
        AND cp.user_id = NEW.cs_user_id
        AND cp.product = 'core'
        AND cp.left_at IS NULL
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_engagement_cs_chat_participants ON core.engagements;
CREATE TRIGGER trg_engagement_cs_chat_participants
  AFTER INSERT OR UPDATE OF cs_user_id ON core.engagements
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_cs_in_chat_participants();

-- ─────────────────────── RLS: substituir o bypass ───────────────────────

DROP POLICY IF EXISTS "Staff can manage messages" ON public.chat_messages;

-- Participantes históricos (já saíram do chat) leem apenas mensagens criadas
-- até o momento do left_at. Permite renderizar a aba "Concluídos" sem expor
-- mensagens posteriores.
CREATE POLICY "Past chat participants can view history"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_participants cp
      WHERE cp.user_id = auth.uid()
        AND cp.company_id = chat_messages.company_id
        AND cp.product = chat_messages.product
        AND cp.left_at IS NOT NULL
        AND chat_messages.created_at <= cp.left_at
    )
  );

-- Admins veem tudo (audit/suporte). Sem WITH CHECK = só SELECT.
CREATE POLICY "Admins can view all messages"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Participantes ativos podem marcar mensagens como lidas. A policy original
-- "Staff can manage messages" cobria isso via FOR ALL; agora explicita.
CREATE POLICY "Chat participants can mark messages as read"
  ON public.chat_messages FOR UPDATE TO authenticated
  USING (
    company_id IN (
      SELECT cp.company_id FROM public.chat_participants cp
      WHERE cp.user_id = auth.uid()
        AND cp.product = chat_messages.product
        AND cp.left_at IS NULL
    )
  )
  WITH CHECK (
    company_id IN (
      SELECT cp.company_id FROM public.chat_participants cp
      WHERE cp.user_id = auth.uid()
        AND cp.product = chat_messages.product
        AND cp.left_at IS NULL
    )
  );
