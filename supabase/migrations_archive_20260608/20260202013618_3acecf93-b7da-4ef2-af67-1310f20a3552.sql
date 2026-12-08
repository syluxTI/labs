-- 1. Criar bucket para materiais de apoio do diagnóstico
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'diagnostic-materials',
  'diagnostic-materials',
  false,
  20971520, -- 20MB
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
);

-- 2. Políticas de storage para o bucket
CREATE POLICY "Users can upload diagnostic materials"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'diagnostic-materials' 
  AND auth.uid() IS NOT NULL
);

CREATE POLICY "Users can view own company materials"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'diagnostic-materials'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can update own materials"
ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'diagnostic-materials'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete own materials"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'diagnostic-materials'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Staff can manage all materials"
ON storage.objects
FOR ALL
USING (
  bucket_id = 'diagnostic-materials'
  AND is_internal_staff(auth.uid())
);