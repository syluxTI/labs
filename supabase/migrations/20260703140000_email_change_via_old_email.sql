-- BRL-202: troca de email do cliente.
--
-- (1) Bug: o GoTrue aplica a troca em auth.users mas NÃO toca
--     shared.profiles.email — as telas (que leem o perfil) continuam
--     mostrando o email antigo e a troca "parece" não ter acontecido.
--     Trigger de sincronização + backfill dos já divergentes.
--
-- (2) Novo fluxo de troca confirmada SOMENTE pelo email ATUAL (antigo):
--     tabela de solicitações consumida pelas edge functions
--     request-email-change / confirm-email-change. O token viaja no link
--     por email; aqui só guardamos o hash (sha-256).

-- ---------------------------------------------------------------------------
-- (1) auth.users.email → shared.profiles.email
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "shared"."sync_profile_email_from_auth"()
RETURNS trigger
LANGUAGE "plpgsql" SECURITY DEFINER
SET "search_path" TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  UPDATE "shared"."profiles"
     SET "email" = NEW."email"
   WHERE "id" = NEW."id"
     AND "email" IS DISTINCT FROM NEW."email";
  RETURN NEW;
END;
$$;

ALTER FUNCTION "shared"."sync_profile_email_from_auth"() OWNER TO "postgres";

DROP TRIGGER IF EXISTS "sync_profile_email_on_auth_change" ON "auth"."users";
CREATE TRIGGER "sync_profile_email_on_auth_change"
  AFTER UPDATE OF "email" ON "auth"."users"
  FOR EACH ROW
  WHEN (OLD."email" IS DISTINCT FROM NEW."email")
  EXECUTE FUNCTION "shared"."sync_profile_email_from_auth"();

-- Backfill: perfis que já divergiram do email de login (2 casos em prod na
-- data desta migration).
UPDATE "shared"."profiles" p
   SET "email" = u."email"
  FROM "auth"."users" u
 WHERE u."id" = p."id"
   AND u."email" IS NOT NULL
   AND p."email" IS DISTINCT FROM u."email";

-- ---------------------------------------------------------------------------
-- (2) Solicitações de troca de email (confirmação pelo email ATUAL)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "shared"."email_change_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "auth"."users"("id") ON DELETE CASCADE,
  "old_email" text NOT NULL,
  "new_email" text NOT NULL,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamptz NOT NULL,
  "confirmed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "email_change_requests_user_idx"
  ON "shared"."email_change_requests" ("user_id");

-- Acesso exclusivo via service role (edge functions): RLS ligado sem policies
-- e grant explícito (o schema shared não tem default privileges para roles da
-- API — sem isto o insert da edge function falha com permission denied).
ALTER TABLE "shared"."email_change_requests" ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE "shared"."email_change_requests" TO "service_role";
