-- Fluxo de aprovação da prova de execução no Kanban (Fase 5):
--   • Líder salva rascunho (draft) ou envia para avaliação (submitted).
--   • Consultor aprova (approved) ou rejeita (rejected) com justificativa.
--   • Rejeição avisa o líder via o estado do card + a justificativa; ele
--     edita e reenvia até ser aprovado.
--
-- Espelha a convenção já usada em core.onboarding_documents
-- (analysis_status / rejected_reason / approved_by / approved_at).

ALTER TABLE "core"."plan_action_progress"
    ADD COLUMN IF NOT EXISTS "evidence_status" "text",
    ADD COLUMN IF NOT EXISTS "evidence_rejection_reason" "text",
    ADD COLUMN IF NOT EXISTS "evidence_submitted_at" timestamp with time zone,
    ADD COLUMN IF NOT EXISTS "evidence_reviewed_at" timestamp with time zone,
    ADD COLUMN IF NOT EXISTS "evidence_reviewed_by" "uuid";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'plan_action_progress_evidence_status_check'
  ) THEN
    ALTER TABLE "core"."plan_action_progress"
      ADD CONSTRAINT "plan_action_progress_evidence_status_check"
      CHECK ("evidence_status" IS NULL OR "evidence_status" = ANY (
        ARRAY['draft'::"text", 'submitted'::"text", 'approved'::"text", 'rejected'::"text"]
      ));
  END IF;
END $$;

COMMENT ON COLUMN "core"."plan_action_progress"."evidence_status" IS
    'Estado da prova: draft | submitted | approved | rejected. NULL = sem prova ainda.';

-- Provas já enviadas no modelo antigo (sem estado) viram "submitted" para
-- entrarem na fila de avaliação do consultor.
UPDATE "core"."plan_action_progress"
   SET "evidence_status" = 'submitted'
 WHERE "evidence_status" IS NULL
   AND (
        "evidence_note" IS NOT NULL
     OR "evidence_url" IS NOT NULL
     OR ("evidence_file_paths" IS NOT NULL AND array_length("evidence_file_paths", 1) > 0)
   );
