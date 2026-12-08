-- BRL-348 — Chat do CORE como grupo (WhatsApp-like)
--
-- Adiciona à public.chat_messages o suporte a:
--   * editar mensagem já enviada  -> coluna edited_at (marca "editada")
--   * responder/quote             -> coluna reply_to_id (auto-referência)
--   * @menções de participantes   -> coluna mentions (uuid[])
--
-- Composição do grupo (todo staff vê/responde todo chat CORE) NÃO precisa de
-- RLS nova: as policies "Internal staff can view/send/mark all messages" já
-- liberam is_internal_staff em todas as chat_messages. A mudança de
-- composição é só na listagem de UI (hooks do inbox CORE).
--
-- Editar: o autor pode editar a qualquer momento. Como a RLS de staff interno
-- é ampla demais pra garantir "só o autor" sozinha, um trigger BEFORE UPDATE
-- bloqueia alteração de conteúdo por não-autor e carimba edited_at.
--
-- DDL idempotente (ADD COLUMN IF NOT EXISTS / DROP POLICY|TRIGGER IF EXISTS)
-- pra não travar a fila de deploy da prod se rodar mais de uma vez.

-- 1) Colunas novas -----------------------------------------------------------
ALTER TABLE "public"."chat_messages"
  ADD COLUMN IF NOT EXISTS "edited_at" timestamptz,
  ADD COLUMN IF NOT EXISTS "reply_to_id" uuid,
  ADD COLUMN IF NOT EXISTS "mentions" uuid[] NOT NULL DEFAULT '{}';

-- FK de reply_to_id -> própria tabela. Se a mensagem citada for apagada,
-- a resposta continua existindo com o quote esvaziado (SET NULL).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chat_messages_reply_to_id_fkey'
  ) THEN
    ALTER TABLE "public"."chat_messages"
      ADD CONSTRAINT "chat_messages_reply_to_id_fkey"
      FOREIGN KEY ("reply_to_id") REFERENCES "public"."chat_messages"("id")
      ON DELETE SET NULL;
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS "idx_chat_messages_reply_to_id"
  ON "public"."chat_messages" ("reply_to_id");

-- 2) Cliente pode editar a PRÓPRIA mensagem ---------------------------------
-- Hoje o cliente não tem UPDATE em chat_messages (usa RPC só pra marcar lida).
-- Espelha a policy "Clients can send messages for own company".
DROP POLICY IF EXISTS "Clients can edit own messages" ON "public"."chat_messages";
CREATE POLICY "Clients can edit own messages" ON "public"."chat_messages"
  FOR UPDATE TO "authenticated"
  USING (
    ("sender_id" = "auth"."uid"())
    AND ("sender_type" = 'client'::"text")
    AND ("company_id" IN ( SELECT "profiles"."company_id"
      FROM "shared"."profiles"
      WHERE ("profiles"."id" = "auth"."uid"())))
  )
  WITH CHECK (
    ("sender_id" = "auth"."uid"())
    AND ("sender_type" = 'client'::"text")
    AND ("company_id" IN ( SELECT "profiles"."company_id"
      FROM "shared"."profiles"
      WHERE ("profiles"."id" = "auth"."uid"())))
  );

-- 3) Guard de edição: só o autor altera conteúdo + carimba edited_at --------
CREATE OR REPLACE FUNCTION "public"."chat_messages_guard_edit"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Só reage quando o conteúdo de fato muda (marca "editada"). Updates de
  -- is_read/read_at/first_staff_response_at passam sem interferência.
  IF NEW.content IS DISTINCT FROM OLD.content THEN
    -- auth.uid() nulo = contexto service_role/backend confiável (backfills),
    -- permitido. Caso contrário, só o autor original edita o conteúdo.
    IF "auth"."uid"() IS NOT NULL AND "auth"."uid"() <> OLD.sender_id THEN
      RAISE EXCEPTION 'Somente o autor pode editar a mensagem';
    END IF;
    NEW.edited_at := now();
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION "public"."chat_messages_guard_edit"() OWNER TO "postgres";

DROP TRIGGER IF EXISTS "trg_chat_messages_guard_edit" ON "public"."chat_messages";
CREATE TRIGGER "trg_chat_messages_guard_edit"
  BEFORE UPDATE ON "public"."chat_messages"
  FOR EACH ROW EXECUTE FUNCTION "public"."chat_messages_guard_edit"();
