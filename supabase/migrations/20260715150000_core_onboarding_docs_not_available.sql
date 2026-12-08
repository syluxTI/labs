-- BRL-314: cliente pode informar que NÃO POSSUI um documento frio da
-- Imersão, para o staff diferenciar "não possui" de "não enviou ainda".
-- Modelo: linha "marker" na própria core.onboarding_documents com
-- analysis_status = 'not_available' e file_path/file_name NULL.
--
-- Por que marker na mesma tabela (e não tabela nova / jsonb no cycle):
--   * reusa as policies RLS existentes (leader insert/delete own, owner
--     full, staff full) sem duplicação;
--   * core.fase_complete conta linhas nos slots obrigatórios sem filtrar
--     analysis_status, então o marker satisfaz o gate da Imersão e o
--     trigger advance_from_doc avança a fase — sem tocar nas funções;
--   * o pipeline staff de pendências filtra analysis_status = 'pending',
--     então o marker nunca aparece como doc a revisar.

ALTER TABLE core.onboarding_documents ALTER COLUMN file_path DROP NOT NULL;
ALTER TABLE core.onboarding_documents ALTER COLUMN file_name DROP NOT NULL;

ALTER TABLE core.onboarding_documents
  DROP CONSTRAINT IF EXISTS onboarding_documents_analysis_status_check;

ALTER TABLE core.onboarding_documents
  ADD CONSTRAINT onboarding_documents_analysis_status_check
  CHECK (analysis_status = ANY (ARRAY[
    'pending'::text,
    'approved'::text,
    'analyzing'::text,
    'analyzed'::text,
    'failed'::text,
    'rejected'::text,
    'skipped'::text,
    'not_available'::text
  ]));

-- Integridade: marker nunca tem arquivo; linha de arquivo sempre tem.
ALTER TABLE core.onboarding_documents
  DROP CONSTRAINT IF EXISTS onboarding_documents_file_presence_check;

ALTER TABLE core.onboarding_documents
  ADD CONSTRAINT onboarding_documents_file_presence_check
  CHECK (
    (analysis_status = 'not_available' AND file_path IS NULL AND file_name IS NULL)
    OR (analysis_status <> 'not_available' AND file_path IS NOT NULL AND file_name IS NOT NULL)
  );

COMMENT ON CONSTRAINT onboarding_documents_file_presence_check
  ON core.onboarding_documents IS
  'BRL-314: analysis_status=not_available é marker de slot ("cliente não possui o documento"), sem arquivo.';

-- No máximo 1 marcação "não possui" por slot/engagement.
CREATE UNIQUE INDEX IF NOT EXISTS onboarding_documents_not_available_uniq
  ON core.onboarding_documents (engagement_id, slot)
  WHERE analysis_status = 'not_available';

-- Upload posterior no mesmo slot limpa a marcação (garantia server-side:
-- um arquivo novo torna a declaração "não possui" obsoleta).
CREATE OR REPLACE FUNCTION core.trg_clear_slot_not_available()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'core', 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.analysis_status IS DISTINCT FROM 'not_available' THEN
    DELETE FROM core.onboarding_documents
     WHERE engagement_id = NEW.engagement_id
       AND slot = NEW.slot
       AND analysis_status = 'not_available'
       AND id <> NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clear_slot_not_available ON core.onboarding_documents;
CREATE TRIGGER clear_slot_not_available
  AFTER INSERT ON core.onboarding_documents
  FOR EACH ROW EXECUTE FUNCTION core.trg_clear_slot_not_available();
