-- Soft-reset de atividades dos clientes (admin) com HISTÓRICO.
--
-- Princípio (decidido com o time): NUNCA excluir de verdade. O reset copia as
-- respostas/submissões atuais do cliente para uma tabela de ARQUIVO (com quem/
-- quando resetou e motivo) e remove das tabelas vivas — o cliente refaz, o
-- read-side dos produtos não muda, e fica o histórico do que ele havia enviado.
--
-- Cobre: Maestro / Atlas / Pulso (salus) via `activity_submissions`, e Vanguard
-- Trilhas via `trilhas_responses` (+ reabre a aula limpando trilha_aula_completions).
-- Granularidade: por atividade/aula (p_activity_key / p_aula_id) OU tudo do cliente
-- naquele produto (parâmetro NULL).
--
-- RPCs são SECURITY DEFINER e checam admin (shared.user_roles_v2 role=admin via
-- o is_admin() de cada schema). search_path vazio + nomes totalmente qualificados.

/* ======================================================================
   MAESTRO
   ====================================================================== */
CREATE TABLE IF NOT EXISTS "maestro"."activity_submissions_archive" (
  "archive_id"    uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  "submission_id" uuid NOT NULL,
  "user_id"       uuid NOT NULL,
  "activity_key"  text NOT NULL,
  "day"           integer,
  "bloco_id"      integer,
  "input"         jsonb,
  "output"        jsonb,
  "model"         text,
  "created_at"    timestamptz,
  "business_id"   uuid,
  "product_id"    uuid,
  "reset_by"      uuid,
  "reset_at"      timestamptz NOT NULL DEFAULT now(),
  "reset_reason"  text
);
CREATE INDEX IF NOT EXISTS "maestro_subs_archive_user_idx"
  ON "maestro"."activity_submissions_archive" ("user_id", "reset_at" DESC);
ALTER TABLE "maestro"."activity_submissions_archive" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view submissions archive" ON "maestro"."activity_submissions_archive";
CREATE POLICY "Admins view submissions archive"
  ON "maestro"."activity_submissions_archive" FOR SELECT USING ("maestro"."is_admin"());

CREATE OR REPLACE FUNCTION "maestro"."admin_reset_submissions"(
  "p_user_id" uuid,
  "p_activity_key" text DEFAULT NULL,
  "p_reason" text DEFAULT NULL
) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE n integer;
BEGIN
  IF NOT "maestro"."is_admin"() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  INSERT INTO "maestro"."activity_submissions_archive"
    (submission_id, user_id, activity_key, day, bloco_id, input, output, model,
     created_at, business_id, product_id, reset_by, reset_reason)
  SELECT id, user_id, activity_key, day, bloco_id, input, output, model,
         created_at, business_id, product_id, auth.uid(), p_reason
  FROM "maestro"."activity_submissions"
  WHERE user_id = p_user_id
    AND (p_activity_key IS NULL OR activity_key = p_activity_key);
  GET DIAGNOSTICS n = ROW_COUNT;
  DELETE FROM "maestro"."activity_submissions"
  WHERE user_id = p_user_id
    AND (p_activity_key IS NULL OR activity_key = p_activity_key);
  RETURN n;
END;
$$;
GRANT EXECUTE ON FUNCTION "maestro"."admin_reset_submissions"(uuid, text, text) TO "authenticated";

/* ======================================================================
   ATLAS
   ====================================================================== */
CREATE TABLE IF NOT EXISTS "atlas"."activity_submissions_archive" (
  "archive_id"    uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  "submission_id" uuid NOT NULL,
  "user_id"       uuid NOT NULL,
  "activity_key"  text NOT NULL,
  "day"           integer,
  "bloco_id"      integer,
  "input"         jsonb,
  "output"        jsonb,
  "model"         text,
  "created_at"    timestamptz,
  "reset_by"      uuid,
  "reset_at"      timestamptz NOT NULL DEFAULT now(),
  "reset_reason"  text
);
CREATE INDEX IF NOT EXISTS "atlas_subs_archive_user_idx"
  ON "atlas"."activity_submissions_archive" ("user_id", "reset_at" DESC);
ALTER TABLE "atlas"."activity_submissions_archive" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view submissions archive" ON "atlas"."activity_submissions_archive";
CREATE POLICY "Admins view submissions archive"
  ON "atlas"."activity_submissions_archive" FOR SELECT USING ("atlas"."is_admin"());

CREATE OR REPLACE FUNCTION "atlas"."admin_reset_submissions"(
  "p_user_id" uuid,
  "p_activity_key" text DEFAULT NULL,
  "p_reason" text DEFAULT NULL
) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE n integer;
BEGIN
  IF NOT "atlas"."is_admin"() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  INSERT INTO "atlas"."activity_submissions_archive"
    (submission_id, user_id, activity_key, day, bloco_id, input, output, model,
     created_at, reset_by, reset_reason)
  SELECT id, user_id, activity_key, day, bloco_id, input, output, model,
         created_at, auth.uid(), p_reason
  FROM "atlas"."activity_submissions"
  WHERE user_id = p_user_id
    AND (p_activity_key IS NULL OR activity_key = p_activity_key);
  GET DIAGNOSTICS n = ROW_COUNT;
  DELETE FROM "atlas"."activity_submissions"
  WHERE user_id = p_user_id
    AND (p_activity_key IS NULL OR activity_key = p_activity_key);
  RETURN n;
END;
$$;
GRANT EXECUTE ON FUNCTION "atlas"."admin_reset_submissions"(uuid, text, text) TO "authenticated";

/* ======================================================================
   PULSO (salus)
   ====================================================================== */
CREATE TABLE IF NOT EXISTS "salus"."activity_submissions_archive" (
  "archive_id"    uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  "submission_id" uuid NOT NULL,
  "user_id"       uuid NOT NULL,
  "activity_key"  text NOT NULL,
  "day"           integer,
  "bloco_id"      integer,
  "input"         jsonb,
  "output"        jsonb,
  "model"         text,
  "created_at"    timestamptz,
  "reset_by"      uuid,
  "reset_at"      timestamptz NOT NULL DEFAULT now(),
  "reset_reason"  text
);
CREATE INDEX IF NOT EXISTS "salus_subs_archive_user_idx"
  ON "salus"."activity_submissions_archive" ("user_id", "reset_at" DESC);
ALTER TABLE "salus"."activity_submissions_archive" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view submissions archive" ON "salus"."activity_submissions_archive";
CREATE POLICY "Admins view submissions archive"
  ON "salus"."activity_submissions_archive" FOR SELECT USING ("salus"."is_admin"());

CREATE OR REPLACE FUNCTION "salus"."admin_reset_submissions"(
  "p_user_id" uuid,
  "p_activity_key" text DEFAULT NULL,
  "p_reason" text DEFAULT NULL
) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE n integer;
BEGIN
  IF NOT "salus"."is_admin"() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  INSERT INTO "salus"."activity_submissions_archive"
    (submission_id, user_id, activity_key, day, bloco_id, input, output, model,
     created_at, reset_by, reset_reason)
  SELECT id, user_id, activity_key, day, bloco_id, input, output, model,
         created_at, auth.uid(), p_reason
  FROM "salus"."activity_submissions"
  WHERE user_id = p_user_id
    AND (p_activity_key IS NULL OR activity_key = p_activity_key);
  GET DIAGNOSTICS n = ROW_COUNT;
  DELETE FROM "salus"."activity_submissions"
  WHERE user_id = p_user_id
    AND (p_activity_key IS NULL OR activity_key = p_activity_key);
  RETURN n;
END;
$$;
GRANT EXECUTE ON FUNCTION "salus"."admin_reset_submissions"(uuid, text, text) TO "authenticated";

/* ======================================================================
   VANGUARD — Trilhas (respostas + reabrir aula via completions)
   ====================================================================== */
CREATE TABLE IF NOT EXISTS "vanguard"."trilhas_responses_archive" (
  "archive_id"   uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  "response_id"  uuid NOT NULL,
  "question_id"  uuid NOT NULL,
  "user_id"      uuid NOT NULL,
  "value"        jsonb,
  "created_at"   timestamptz,
  "reset_by"     uuid,
  "reset_at"     timestamptz NOT NULL DEFAULT now(),
  "reset_reason" text
);
CREATE INDEX IF NOT EXISTS "vanguard_trilhas_resp_archive_user_idx"
  ON "vanguard"."trilhas_responses_archive" ("user_id", "reset_at" DESC);
ALTER TABLE "vanguard"."trilhas_responses_archive" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view trilhas responses archive" ON "vanguard"."trilhas_responses_archive";
CREATE POLICY "Admins view trilhas responses archive"
  ON "vanguard"."trilhas_responses_archive" FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM "shared"."user_roles_v2"
    WHERE "user_id" = auth.uid() AND "role" = 'admin'
  ));

CREATE OR REPLACE FUNCTION "vanguard"."admin_reset_trilhas"(
  "p_user_id" uuid,
  "p_aula_id" uuid DEFAULT NULL,
  "p_reason" text DEFAULT NULL
) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE n integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "shared"."user_roles_v2"
    WHERE "user_id" = auth.uid() AND "role" = 'admin'
  ) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  -- Arquiva as respostas (conteúdo do cliente), opcionalmente só de uma aula.
  INSERT INTO "vanguard"."trilhas_responses_archive"
    (response_id, question_id, user_id, value, created_at, reset_by, reset_reason)
  SELECT r.id, r.question_id, r.user_id, r.value, r.created_at, auth.uid(), p_reason
  FROM "vanguard"."trilhas_responses" r
  WHERE r.user_id = p_user_id
    AND (p_aula_id IS NULL OR r.question_id IN (
      SELECT q.id FROM "vanguard"."trilhas_questions" q WHERE q.aula_id = p_aula_id
    ));
  GET DIAGNOSTICS n = ROW_COUNT;

  DELETE FROM "vanguard"."trilhas_responses" r
  WHERE r.user_id = p_user_id
    AND (p_aula_id IS NULL OR r.question_id IN (
      SELECT q.id FROM "vanguard"."trilhas_questions" q WHERE q.aula_id = p_aula_id
    ));

  -- Reabre: limpa a conclusão da(s) aula(s) para o cliente refazer.
  DELETE FROM "vanguard"."trilha_aula_completions"
  WHERE user_id = p_user_id
    AND (p_aula_id IS NULL OR aula_id = p_aula_id);

  RETURN n;
END;
$$;
GRANT EXECUTE ON FUNCTION "vanguard"."admin_reset_trilhas"(uuid, uuid, text) TO "authenticated";
