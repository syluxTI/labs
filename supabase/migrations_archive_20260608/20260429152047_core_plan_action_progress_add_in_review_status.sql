
ALTER TABLE core.plan_action_progress
  DROP CONSTRAINT plan_action_progress_status_check;

ALTER TABLE core.plan_action_progress
  ADD CONSTRAINT plan_action_progress_status_check
  CHECK (status = ANY (ARRAY[
    'pending'::text,
    'in_progress'::text,
    'in_review'::text,
    'done'::text,
    'blocked'::text,
    'cancelled'::text
  ]));

COMMENT ON CONSTRAINT plan_action_progress_status_check ON core.plan_action_progress IS
  'Kanban column states. in_review = "Em validação" (awaiting consultant approval before transitioning to done).';
;
