-- Storage bucket pra banners do Match Vanguard.
--
-- Bucket é PÚBLICO porque o card é visível pra todos os membros do Vanguard
-- e usar getPublicUrl() simplifica o frontend (sem signed URLs).
-- Conteúdo é só foto/banner curado pelo dono ou pela CS, então a exposição
-- pública é o comportamento esperado.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'match-vanguard',
  'match-vanguard',
  true,
  5242880, -- 5MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Policies: estrutura de pastas é {company_id}/{filename}
--
-- - SELECT: bucket é public, então qualquer um lê sem policy
-- - INSERT/UPDATE/DELETE: cliente só na pasta da própria empresa; staff em qualquer

-- Pattern: comparação text-vs-text (igual chat-attachments / monitorias /
-- diagnostic-materials) — `storage.foldername` devolve text[], então castamos
-- `company_id` pra text. O cast inverso (foldername → uuid) também funciona
-- isolado mas falha dentro de WITH CHECK em alguns paths.
DROP POLICY IF EXISTS "Match Vanguard: client uploads own company folder" ON storage.objects;
CREATE POLICY "Match Vanguard: client uploads own company folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'match-vanguard'
    AND (
      public.is_internal_staff(auth.uid())
      OR (storage.foldername(name))[1] IN (
        SELECT (p.company_id)::text FROM shared.profiles p WHERE p.id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Match Vanguard: client updates own company folder" ON storage.objects;
CREATE POLICY "Match Vanguard: client updates own company folder"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'match-vanguard'
    AND (
      public.is_internal_staff(auth.uid())
      OR (storage.foldername(name))[1] IN (
        SELECT (p.company_id)::text FROM shared.profiles p WHERE p.id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Match Vanguard: client deletes own company folder" ON storage.objects;
CREATE POLICY "Match Vanguard: client deletes own company folder"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'match-vanguard'
    AND (
      public.is_internal_staff(auth.uid())
      OR (storage.foldername(name))[1] IN (
        SELECT (p.company_id)::text FROM shared.profiles p WHERE p.id = auth.uid()
      )
    )
  );

