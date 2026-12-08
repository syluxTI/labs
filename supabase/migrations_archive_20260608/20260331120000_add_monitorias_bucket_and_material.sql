-- ============================================================================
-- Add material_path column + create monitorias storage bucket
-- ============================================================================

-- 1. Add material_path column for downloadable materials
ALTER TABLE public.monitorias ADD COLUMN material_path TEXT;

-- 2. Create monitorias storage bucket (private, 50MB limit)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'monitorias',
  'monitorias',
  false,
  52428800, -- 50 MB
  ARRAY[
    'image/jpeg','image/png','image/webp','image/gif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
) ON CONFLICT (id) DO NOTHING;

-- 3. Storage RLS policies
CREATE POLICY "Staff can upload monitorias files"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'monitorias' AND is_internal_staff(auth.uid()));

CREATE POLICY "Staff can update monitorias files"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'monitorias' AND is_internal_staff(auth.uid()));

CREATE POLICY "Staff can delete monitorias files"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'monitorias' AND is_internal_staff(auth.uid()));

CREATE POLICY "Authenticated users can read monitorias files"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'monitorias');
