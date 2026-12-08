-- Prova de execução do líder no Kanban (Fase 5) pode ter DOIS formatos ao
-- mesmo tempo: um arquivo enviado para o bucket `core-documents` e/ou um
-- link externo. Até aqui só existia `evidence_url`, que precisava escolher
-- entre um ou outro. Separamos o arquivo do link para que ambos coexistam,
-- fiquem salvos e o consultor consiga ver os dois.
--
--   • evidence_file_path -> path bucket-relativo do arquivo enviado (a UI
--     resolve uma signed URL fresca na hora de abrir).
--   • evidence_url       -> link externo (Google Drive, etc.).
--   • evidence_note      -> descrição textual da entrega.

ALTER TABLE "core"."plan_action_progress"
    ADD COLUMN IF NOT EXISTS "evidence_file_path" "text";

COMMENT ON COLUMN "core"."plan_action_progress"."evidence_file_path" IS
    'Path no bucket core-documents do arquivo de prova enviado pelo líder. Coexiste com evidence_url (link externo).';

-- Backfill defensivo: qualquer valor já gravado em evidence_url que NÃO seja
-- um link http (ou seja, um path de arquivo do modelo antigo) passa a viver
-- em evidence_file_path, deixando evidence_url apenas para links externos.
UPDATE "core"."plan_action_progress"
   SET "evidence_file_path" = "evidence_url",
       "evidence_url" = NULL
 WHERE "evidence_url" IS NOT NULL
   AND "evidence_url" NOT LIKE 'http%'
   AND "evidence_file_path" IS NULL;
