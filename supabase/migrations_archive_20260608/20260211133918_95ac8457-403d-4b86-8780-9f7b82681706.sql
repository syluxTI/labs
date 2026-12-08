
-- Fix diagnostic-materials: drop old user_id-based policies, replace with company_id-based
DROP POLICY IF EXISTS "Users can view own company materials" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own company materials" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own company materials" ON storage.objects;

CREATE POLICY "Users can view own company materials"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'diagnostic-materials'
  AND (storage.foldername(name))[1] IN (
    SELECT company_id::text FROM profiles WHERE id = auth.uid()
  )
);

CREATE POLICY "Users can update own company materials"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'diagnostic-materials'
  AND (storage.foldername(name))[1] IN (
    SELECT company_id::text FROM profiles WHERE id = auth.uid()
  )
);

CREATE POLICY "Users can delete own company materials"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'diagnostic-materials'
  AND (storage.foldername(name))[1] IN (
    SELECT company_id::text FROM profiles WHERE id = auth.uid()
  )
);

-- Fix images bucket: add RLS policies
DROP POLICY IF EXISTS "Users can upload own profile images" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view images" ON storage.objects;
DROP POLICY IF EXISTS "Staff can manage all images" ON storage.objects;

CREATE POLICY "Users can upload own profile images"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'images'
  AND auth.uid() IS NOT NULL
  AND (storage.foldername(name))[1] = 'profiles'
  AND starts_with((storage.filename(name)), auth.uid()::text)
);

CREATE POLICY "Anyone can view images"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'images'
);

CREATE POLICY "Staff can manage all images"
ON storage.objects FOR ALL
USING (
  bucket_id = 'images'
  AND is_internal_staff(auth.uid())
);
