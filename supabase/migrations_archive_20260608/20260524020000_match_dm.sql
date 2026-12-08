-- ============================================================================
-- Match: mensagens 1:1 entre empresas matchadas ("dm")
-- ============================================================================
--
-- Atende ao item 5 do MVP do CLAUDE.md:
--   "Mensagens 1:1 — direct messages entre membros (Supabase Realtime)."
--
-- Não usa public.chat_messages porque aquela tabela é cliente↔staff (escopo
-- por company_id, sem suporte pra cliente↔cliente nas policies atuais).
-- Aqui criamos duas tabelas dedicadas no schema `match`:
--
--   match.dm_threads   — uma linha por par de empresas; canonicalizamos
--                        (company_a_id < company_b_id) pra evitar duplicados.
--   match.dm_messages  — mensagens individuais, FK na thread.
--
-- Regra de negócio: só dá pra abrir thread se as duas empresas já têm um
-- match mutual em match.interests. A policy de INSERT enforça isso.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. match.dm_threads
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS match.dm_threads (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_a_id    UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  company_b_id    UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  last_message_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- canonical: smaller UUID first → uma única thread por par.
  CONSTRAINT dm_threads_canonical_order CHECK (company_a_id < company_b_id),
  UNIQUE (company_a_id, company_b_id)
);

CREATE INDEX idx_match_dm_threads_company_a ON match.dm_threads(company_a_id);
CREATE INDEX idx_match_dm_threads_company_b ON match.dm_threads(company_b_id);
CREATE INDEX idx_match_dm_threads_last_message
  ON match.dm_threads(last_message_at DESC NULLS LAST);

COMMENT ON TABLE match.dm_threads IS
  'DM thread entre duas empresas matchadas. Canonical ordering (company_a_id < company_b_id) evita duplicatas.';

-- ---------------------------------------------------------------------------
-- 2. match.dm_messages
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS match.dm_messages (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id         UUID NOT NULL REFERENCES match.dm_threads(id) ON DELETE CASCADE,
  sender_company_id UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  sender_user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  body              TEXT NOT NULL CHECK (length(body) > 0 AND length(body) <= 4000),
  read_at           TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_match_dm_messages_thread_created
  ON match.dm_messages(thread_id, created_at);
CREATE INDEX idx_match_dm_messages_unread
  ON match.dm_messages(thread_id)
  WHERE read_at IS NULL;

COMMENT ON TABLE match.dm_messages IS
  'Mensagens das DM threads. Ordenadas por created_at. read_at é stamp do destinatário.';

-- ---------------------------------------------------------------------------
-- 3. Trigger: bump last_message_at na thread quando chega mensagem nova
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION match.bump_dm_thread_last_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = match, pg_temp
AS $$
BEGIN
  UPDATE match.dm_threads
     SET last_message_at = NEW.created_at
   WHERE id = NEW.thread_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_bump_dm_thread_last_message
  AFTER INSERT ON match.dm_messages
  FOR EACH ROW EXECUTE FUNCTION match.bump_dm_thread_last_message();

-- ---------------------------------------------------------------------------
-- 4. Helper: existe match mutual entre duas empresas?
--    Usado pelas policies de INSERT em threads.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION match.companies_are_mutually_matched(
  _company_a UUID,
  _company_b UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = match, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM match.interests
     WHERE status = 'mutual'
       AND ((from_company_id = _company_a AND to_company_id = _company_b)
         OR (from_company_id = _company_b AND to_company_id = _company_a))
  );
$$;

GRANT EXECUTE ON FUNCTION match.companies_are_mutually_matched(UUID, UUID)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. RLS — threads
-- ---------------------------------------------------------------------------

ALTER TABLE match.dm_threads ENABLE ROW LEVEL SECURITY;

-- Visível só pras duas companies da thread (e staff).
CREATE POLICY "Thread visible to its two companies"
  ON match.dm_threads FOR SELECT TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR company_a_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    OR company_b_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

-- Insert: o user precisa ser de uma das duas companies E elas precisam ter
-- match mutual.
CREATE POLICY "Mutual matches can open a thread"
  ON match.dm_threads FOR INSERT TO authenticated
  WITH CHECK (
    public.is_internal_staff(auth.uid())
    OR (
      (company_a_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
        OR company_b_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
      AND match.companies_are_mutually_matched(company_a_id, company_b_id)
    )
  );

-- Staff pode atualizar (ex: arquivar thread no futuro).
CREATE POLICY "Staff can update threads"
  ON match.dm_threads FOR UPDATE TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- ---------------------------------------------------------------------------
-- 6. RLS — messages
-- ---------------------------------------------------------------------------

ALTER TABLE match.dm_messages ENABLE ROW LEVEL SECURITY;

-- Visíveis se o user enxerga a thread.
CREATE POLICY "Messages visible to thread members"
  ON match.dm_messages FOR SELECT TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR EXISTS (
      SELECT 1 FROM match.dm_threads t
       WHERE t.id = match.dm_messages.thread_id
         AND (t.company_a_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
           OR t.company_b_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  );

-- Insert: o user precisa ser de uma das duas companies da thread, e o
-- sender_* tem que bater com o user.
CREATE POLICY "Thread members can send messages"
  ON match.dm_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_user_id = auth.uid()
    AND sender_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM match.dm_threads t
       WHERE t.id = match.dm_messages.thread_id
         AND (t.company_a_id = sender_company_id OR t.company_b_id = sender_company_id))
  );

-- Update só pra marcar como lida (read_at). Restringimos a quem RECEBE (não
-- o sender) pra evitar marcar own messages como read.
CREATE POLICY "Recipient can mark messages as read"
  ON match.dm_messages FOR UPDATE TO authenticated
  USING (
    sender_user_id <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM match.dm_threads t
       WHERE t.id = match.dm_messages.thread_id
         AND (t.company_a_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
           OR t.company_b_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  )
  WITH CHECK (
    sender_user_id <> auth.uid()
  );

-- Staff pode tudo.
CREATE POLICY "Staff can manage messages"
  ON match.dm_messages FOR ALL TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- ---------------------------------------------------------------------------
-- 7. Grants
-- ---------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON match.dm_threads, match.dm_messages
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8. Realtime publication
--    Habilita o realtime channel pra match.dm_messages — frontend usa
--    matchClient.channel('match-dm-:thread_id').on('postgres_changes', ...).
-- ---------------------------------------------------------------------------

ALTER PUBLICATION supabase_realtime ADD TABLE match.dm_messages;

COMMIT;
