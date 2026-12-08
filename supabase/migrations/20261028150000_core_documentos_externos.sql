-- CORE: documentos externos — atas de reuniões feitas fora da plataforma.
--
-- Reunião por telefone, presencial ou em outra ferramenta não passa pelo
-- pipeline de transcrição, e a ata fica fora do CORE. A aba "Documentos
-- externos" da página da empresa (visão da equipe) guarda o arquivo (PDF, Word
-- ou imagem) com título, data da reunião e uma observação.
--
-- Só a equipe BRL vê: o cliente não tem policy nesta tabela, e os relatórios
-- de IA (Evolução, Relatório final) continuam lendo só as atas da plataforma.
--
-- O arquivo vai para o bucket `core-documents` em
-- `<uid de quem enviou>/externos/<company_id>/<arquivo>`: a primeira pasta é a
-- regra de escrita do bucket, e a equipe já lê tudo ("staff read all").

CREATE TABLE IF NOT EXISTS core.external_documents (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  -- Acompanhamento e ciclo ativos quando o documento foi enviado (contexto).
  engagement_id uuid REFERENCES core.engagements(id) ON DELETE SET NULL,
  cycle_id      uuid REFERENCES core.cycles(id) ON DELETE SET NULL,
  title         text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 200),
  meeting_date  date NOT NULL,
  notes         text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  file_path     text NOT NULL UNIQUE,
  file_name     text NOT NULL,
  mime_type     text,
  size_bytes    bigint,
  uploaded_by   uuid DEFAULT auth.uid(),
  created_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE core.external_documents IS
  'Documentos externos da empresa no CORE (atas de reuniões feitas fora da plataforma). Só a equipe BRL lê e escreve; o arquivo fica em core-documents/<uid>/externos/<company_id>/.';

CREATE INDEX IF NOT EXISTS external_documents_company_date_idx
  ON core.external_documents (company_id, meeting_date DESC);
CREATE INDEX IF NOT EXISTS external_documents_engagement_idx
  ON core.external_documents (engagement_id);
CREATE INDEX IF NOT EXISTS external_documents_cycle_idx
  ON core.external_documents (cycle_id);

ALTER TABLE core.external_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "core.external_documents: staff full access" ON core.external_documents;
CREATE POLICY "core.external_documents: staff full access"
  ON core.external_documents
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_internal_staff(auth.uid())))
  WITH CHECK ((SELECT public.is_internal_staff(auth.uid())));

GRANT SELECT, INSERT, UPDATE, DELETE ON core.external_documents TO authenticated, service_role;

-- Qualquer pessoa da equipe exclui um documento externo, não só quem enviou: o
-- bucket só deixa cada um apagar a própria pasta, então a subpasta `externos`
-- ganha a exclusão pela equipe. Ler e enviar seguem as policies que já existem.
DROP POLICY IF EXISTS "core-documents: staff delete externos" ON storage.objects;
CREATE POLICY "core-documents: staff delete externos"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'core-documents'
    AND (storage.foldername(name))[2] = 'externos'
    AND (SELECT public.is_internal_staff(auth.uid()))
  );
