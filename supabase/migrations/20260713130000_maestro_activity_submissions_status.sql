-- BRL-278: geração assíncrona de Playbook/Planejamento.
-- As edge functions maestro-playbook/maestro-planejamento passam a inserir a
-- linha com status='generating' ANTES da IA rodar (em background via
-- EdgeRuntime.waitUntil) e flipam para completed/failed ao terminar. O default
-- 'completed' mantém todas as linhas existentes — e todas as demais atividades,
-- que inserem sem informar status — como "prontas".
ALTER TABLE "maestro"."activity_submissions"
  ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS "error_message" text;

ALTER TABLE "maestro"."activity_submissions"
  DROP CONSTRAINT IF EXISTS "activity_submissions_status_check";
ALTER TABLE "maestro"."activity_submissions"
  ADD CONSTRAINT "activity_submissions_status_check"
  CHECK ("status" IN ('generating', 'completed', 'failed'));

COMMENT ON COLUMN "maestro"."activity_submissions"."status" IS
  'generating = edge function ainda produzindo o output em background (Playbook/Planejamento); completed = documento pronto; failed = geração falhou (ver error_message). Linhas legadas e atividades síncronas usam o default completed.';

-- Guard de duplicidade das edge fns: no máximo UMA geração em andamento por
-- usuário/atividade/produto. Único (e não índice simples) para fechar a race
-- de duas chamadas simultâneas — a segunda insert falha com 23505 e a função
-- devolve a linha da primeira. COALESCE porque product_id é NULL para event
-- users e NULLs não colidem em unique index.
DROP INDEX IF EXISTS "maestro"."idx_maestro_activity_submissions_generating";
CREATE UNIQUE INDEX IF NOT EXISTS "uq_maestro_activity_submissions_generating"
  ON "maestro"."activity_submissions" (
    "user_id",
    "activity_key",
    COALESCE("product_id", '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE "status" = 'generating';
