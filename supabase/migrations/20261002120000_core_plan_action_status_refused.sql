-- Kanban da Execução Guiada: novo status `refused` ("Recusado pelo Cliente").
--
-- O Kanban (fase5/KanbanPage) ganhou a coluna "Recusado pelo Cliente", que
-- grava plan_action_progress.status = 'refused'. A restrição de status não
-- conhecia esse valor, então mover um card para a coluna falhava com
-- violação de CHECK. Esta migration só amplia a lista; nenhum valor sai.
--
-- Mapa coluna → status no Kanban de hoje:
--   pending     Backlog
--   in_review   A fazer
--   in_progress Em execução
--   done        Concluído
--   refused     Recusado pelo Cliente
--   blocked / cancelled  (fora do board; seguem válidos)

ALTER TABLE "core"."plan_action_progress"
  DROP CONSTRAINT IF EXISTS "plan_action_progress_status_check";

ALTER TABLE "core"."plan_action_progress"
  ADD CONSTRAINT "plan_action_progress_status_check"
  CHECK ("status" = ANY (ARRAY[
    'pending'::text,
    'in_progress'::text,
    'in_review'::text,
    'done'::text,
    'blocked'::text,
    'cancelled'::text,
    'refused'::text
  ]));

COMMENT ON CONSTRAINT "plan_action_progress_status_check" ON "core"."plan_action_progress" IS
  'Colunas do Kanban da Execução Guiada: pending = Backlog, in_review = A fazer, in_progress = Em execução, done = Concluído, refused = Recusado pelo Cliente. blocked e cancelled ficam fora do board.';
