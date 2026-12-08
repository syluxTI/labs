-- A prova de execução do líder pode ter MAIS DE UM arquivo. Trocamos a
-- coluna singular `evidence_file_path` (text) por `evidence_file_paths`
-- (text[]), preservando o arquivo já enviado. `evidence_url` (link externo)
-- e `evidence_note` (descrição) continuam como estão.

ALTER TABLE "core"."plan_action_progress"
    ADD COLUMN IF NOT EXISTS "evidence_file_paths" "text"[];

COMMENT ON COLUMN "core"."plan_action_progress"."evidence_file_paths" IS
    'Paths no bucket core-documents dos arquivos de prova enviados pelo líder (vários). Coexiste com evidence_url (link externo).';

-- Migra o valor singular existente para o array.
UPDATE "core"."plan_action_progress"
   SET "evidence_file_paths" = ARRAY["evidence_file_path"]
 WHERE "evidence_file_path" IS NOT NULL
   AND "evidence_file_paths" IS NULL;

ALTER TABLE "core"."plan_action_progress"
    DROP COLUMN IF EXISTS "evidence_file_path";
