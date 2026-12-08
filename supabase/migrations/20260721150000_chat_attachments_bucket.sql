-- Bucket `chat-attachments` (anexos do chat cliente↔staff, Vanguard + CORE).
--
-- O bucket já existe na PROD (foi criado direto, fora de migração), mas nunca
-- foi capturado no repo — então no stack LOCAL ele não existe e o upload de
-- anexo do cliente falha ("Bucket not found"). Isto traz o bucket + RLS pro
-- repo pra ter paridade local/prod.
--
-- Idempotente e conservador com a prod:
--   * O INSERT do bucket usa ON CONFLICT DO NOTHING — se já existe (prod), a
--     config existente é preservada (não sobrescreve size limit/mime types).
--   * As policies usam nomes próprios + DROP IF EXISTS. RLS é permissiva (OR),
--     então adicioná-las é aditivo e reflete o acesso pretendido:
--       - staff interno acessa tudo;
--       - o cliente acessa só a pasta da própria empresa.
--
-- Convenção de path: {companyId}/{timestamp}_{arquivo}
-- => (storage.foldername(name))[1] = companyId

-- 1. Bucket (privado; leitura via signed URL) ----------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('chat-attachments', 'chat-attachments', false, 52428800) -- 50 MB
ON CONFLICT (id) DO NOTHING;

-- 2. Upload: staff interno OU o cliente da empresa dona da pasta ----------------
DROP POLICY IF EXISTS "Chat attachments: upload to own company folder" ON storage.objects;
CREATE POLICY "Chat attachments: upload to own company folder"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'chat-attachments'
  AND (
    public.is_internal_staff(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM shared.profiles p
      WHERE p.id = auth.uid()
        AND p.company_id::text = (storage.foldername(name))[1]
    )
  )
);

-- 3. Leitura (download / signed URL): mesma regra ------------------------------
DROP POLICY IF EXISTS "Chat attachments: read own company folder" ON storage.objects;
CREATE POLICY "Chat attachments: read own company folder"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'chat-attachments'
  AND (
    public.is_internal_staff(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM shared.profiles p
      WHERE p.id = auth.uid()
        AND p.company_id::text = (storage.foldername(name))[1]
    )
  )
);

-- 4. Delete: só staff interno --------------------------------------------------
DROP POLICY IF EXISTS "Chat attachments: staff deletes" ON storage.objects;
CREATE POLICY "Chat attachments: staff deletes"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'chat-attachments'
  AND public.is_internal_staff(auth.uid())
);
