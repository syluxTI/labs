-- BRL-340: "Não possuo esses dados". O cliente pode PULAR uma atividade em vez
-- de inventar dados só para destravar o Playbook/Planejamento.
--
-- Modelado como um novo status na tabela append-only de submissões, com
-- input={} e output={"skipped":true}. Reaproveitar a tabela (em vez
-- de criar uma nova) herda de graça:
--   - o escopo por company_id/product_id (BRL-295);
--   - a leitura por workspace compartilhado (BRL-223);
--   - o arquivamento no reset de admin;
--   - o trigger de cap de tentativas (BRL-318), que retorna cedo para qualquer
--     status <> 'completed' — ou seja, PULAR NÃO CONSOME TENTATIVA por
--     construção, sem precisar tocar no trigger.

ALTER TABLE "maestro"."activity_submissions"
  DROP CONSTRAINT IF EXISTS "activity_submissions_status_check";
ALTER TABLE "maestro"."activity_submissions"
  ADD CONSTRAINT "activity_submissions_status_check"
  CHECK ("status" IN ('generating', 'completed', 'failed', 'skipped'));

COMMENT ON COLUMN "maestro"."activity_submissions"."status" IS
  'generating = edge function ainda produzindo o output em background (Playbook/Planejamento); completed = documento pronto; failed = geração falhou (ver error_message); skipped = o cliente declarou não possuir os dados (BRL-340) — resolve o gate do Playbook/Planejamento mas NÃO é conteúdo e nunca deve ser lido como resposta. Linhas legadas e atividades síncronas usam o default completed.';

-- No máximo UM skip vivo por (usuário, atividade, alvo). Fecha a race de duplo
-- clique e torna o "pular" idempotente — o segundo insert bate 23505 e o client
-- trata como sucesso. COALESCE porque company_id/product_id são NULL em
-- atividades user-scope e em event users, e NULLs não colidem em unique index.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_maestro_activity_submissions_skipped"
  ON "maestro"."activity_submissions" (
    "user_id",
    "activity_key",
    COALESCE("company_id", '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE("product_id", '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE "status" = 'skipped';

-- O arquivo (20260626120000) nasceu ANTES da coluna status (20260713130000).
-- Sem esta coluna, arquivar um skip perde justamente a informação de que a
-- linha era um skip, e não uma resposta real do cliente.
ALTER TABLE "maestro"."activity_submissions_archive"
  ADD COLUMN IF NOT EXISTS "status" text;

-- Reset de admin passa a carregar o status para o arquivo. Corpo idêntico ao de
-- 20260626120000 fora as duas colunas novas.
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
     created_at, business_id, product_id, status, reset_by, reset_reason)
  SELECT id, user_id, activity_key, day, bloco_id, input, output, model,
         created_at, business_id, product_id, status, auth.uid(), p_reason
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

-- Desfazer o skip (o cliente conseguiu os dados depois).
--
-- RPC em vez de policy de DELETE de propósito: (a) mantém o princípio do
-- 20260626120000 — "NUNCA excluir de verdade" — arquivando antes de remover;
-- (b) uma policy de DELETE na tabela viva é superfície permanente que uma
-- migração futura pode alargar por acidente, enquanto a RPC é um caminho único
-- e auditável; (c) a alternativa UPDATE->'unskipped' seria pior, porque a
-- policy deixaria o cliente reescrever input/output da linha e ainda deixaria
-- tombstones que todo read site passaria a ter que filtrar.
--
-- Nunca toca em linhas completed/generating/failed, e nunca em linha de outro
-- usuário: o WHERE é fechado em auth.uid() e status='skipped'.
CREATE OR REPLACE FUNCTION "maestro"."unskip_activity"(
  "p_activity_key" text,
  "p_company_id"   uuid DEFAULT NULL,
  "p_product_id"   uuid DEFAULT NULL
) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE n integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  INSERT INTO "maestro"."activity_submissions_archive"
    (submission_id, user_id, activity_key, day, bloco_id, input, output, model,
     created_at, business_id, product_id, status, reset_by, reset_reason)
  SELECT id, user_id, activity_key, day, bloco_id, input, output, model,
         created_at, business_id, product_id, status, auth.uid(),
         'BRL-340: cliente desfez o "não possuo esses dados"'
  FROM "maestro"."activity_submissions"
  WHERE user_id = auth.uid()
    AND activity_key = p_activity_key
    AND status = 'skipped'
    AND company_id IS NOT DISTINCT FROM p_company_id
    AND product_id IS NOT DISTINCT FROM p_product_id;
  GET DIAGNOSTICS n = ROW_COUNT;

  DELETE FROM "maestro"."activity_submissions"
  WHERE user_id = auth.uid()
    AND activity_key = p_activity_key
    AND status = 'skipped'
    AND company_id IS NOT DISTINCT FROM p_company_id
    AND product_id IS NOT DISTINCT FROM p_product_id;

  RETURN n;
END;
$$;

GRANT EXECUTE ON FUNCTION "maestro"."unskip_activity"(text, uuid, uuid) TO "authenticated";

COMMENT ON FUNCTION "maestro"."unskip_activity"(text, uuid, uuid) IS
  'BRL-340: desfaz um skip do próprio usuário, arquivando a linha antes de remover. Devolve quantas linhas foram desfeitas (0 se não havia skip). Nunca toca em linhas completed/generating/failed nem em linhas de outro usuário.';
