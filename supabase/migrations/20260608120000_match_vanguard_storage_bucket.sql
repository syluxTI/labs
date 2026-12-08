-- BRL Match storage bucket + RLS policies.
--
-- The `match-vanguard` bucket (logos, banners, product images uploaded via
-- src/lib/match-upload.ts) and its storage.objects policies were originally
-- created by hand in the Supabase dashboard, so they were absent from the
-- migration history. This codifies them so a clean `supabase db reset` (or a
-- fresh environment) comes up with working Match image uploads.
--
-- Path convention: {companyId}/{logo|banner|product}-{timestamp}.webp
-- Public bucket — reads go through the public CDN, so no SELECT policy is
-- needed; only INSERT/UPDATE/DELETE are gated to a user's own company folder.

-- 1. Bucket --------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'match-vanguard',
  'match-vanguard',
  true,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. RLS policies on storage.objects ------------------------------------------
-- A user may write into the folder named after their own company_id
-- (storage.foldername(name)[1]); internal staff bypass the folder check.

DROP POLICY IF EXISTS "Match Vanguard: client uploads own company folder" ON storage.objects;
CREATE POLICY "Match Vanguard: client uploads own company folder"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'match-vanguard'
  AND (
    public.is_internal_staff(auth.uid())
    OR (storage.foldername(name))[1] IN (
      SELECT (p.company_id)::text
      FROM shared.profiles p
      WHERE p.id = auth.uid()
    )
  )
);

DROP POLICY IF EXISTS "Match Vanguard: client updates own company folder" ON storage.objects;
CREATE POLICY "Match Vanguard: client updates own company folder"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'match-vanguard'
  AND (
    public.is_internal_staff(auth.uid())
    OR (storage.foldername(name))[1] IN (
      SELECT (p.company_id)::text
      FROM shared.profiles p
      WHERE p.id = auth.uid()
    )
  )
);

DROP POLICY IF EXISTS "Match Vanguard: client deletes own company folder" ON storage.objects;
CREATE POLICY "Match Vanguard: client deletes own company folder"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'match-vanguard'
  AND (
    public.is_internal_staff(auth.uid())
    OR (storage.foldername(name))[1] IN (
      SELECT (p.company_id)::text
      FROM shared.profiles p
      WHERE p.id = auth.uid()
    )
  )
);
