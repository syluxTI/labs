-- BRL Match DM: anexos de áudio.
--
-- 1. match.dm_messages ganha colunas de anexo (mesmo shape do public.chat_messages
--    do chat Vanguard) e o CHECK do body passa a aceitar body vazio quando a
--    mensagem carrega um anexo (mensagem só-áudio).
-- 2. Bucket privado `match-dm` para os arquivos, com path {threadId}/{arquivo}.
--    Não dá pra reusar o `chat-attachments`: o SELECT de lá é por pasta da
--    própria empresa, e numa DM a empresa parceira também precisa ler o áudio.
--    Aqui o acesso (INSERT/SELECT) é dos participantes da thread.

-- 1. Colunas de anexo -----------------------------------------------------------
ALTER TABLE match.dm_messages
  ADD COLUMN IF NOT EXISTS attachment_path text,
  ADD COLUMN IF NOT EXISTS attachment_name text,
  ADD COLUMN IF NOT EXISTS attachment_type text,
  ADD COLUMN IF NOT EXISTS attachment_size bigint;

ALTER TABLE match.dm_messages DROP CONSTRAINT IF EXISTS dm_messages_body_check;
ALTER TABLE match.dm_messages ADD CONSTRAINT dm_messages_body_check
  CHECK (
    length(body) <= 4000
    AND (length(body) > 0 OR attachment_path IS NOT NULL)
  );

-- 2. Bucket ---------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'match-dm',
  'match-dm',
  false, -- privado: leitura via signed URL, gated por RLS de participante
  26214400, -- 25 MB (áudios de até 5min em webm/opus ficam bem abaixo disso)
  ARRAY['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 3. RLS: participantes da thread leem/escrevem na pasta {threadId}/* ------------
DROP POLICY IF EXISTS "Match DM: participants upload to own thread" ON storage.objects;
CREATE POLICY "Match DM: participants upload to own thread"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'match-dm'
  AND (
    public.is_internal_staff(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM match.dm_threads t
      JOIN shared.profiles p ON p.id = auth.uid()
      WHERE t.id::text = (storage.foldername(name))[1]
        AND (t.company_a_id = p.company_id OR t.company_b_id = p.company_id)
    )
  )
);

DROP POLICY IF EXISTS "Match DM: participants read own thread" ON storage.objects;
CREATE POLICY "Match DM: participants read own thread"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'match-dm'
  AND (
    public.is_internal_staff(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM match.dm_threads t
      JOIN shared.profiles p ON p.id = auth.uid()
      WHERE t.id::text = (storage.foldername(name))[1]
        AND (t.company_a_id = p.company_id OR t.company_b_id = p.company_id)
    )
  )
);

DROP POLICY IF EXISTS "Match DM: staff deletes attachments" ON storage.objects;
CREATE POLICY "Match DM: staff deletes attachments"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'match-dm'
  AND public.is_internal_staff(auth.uid())
);
