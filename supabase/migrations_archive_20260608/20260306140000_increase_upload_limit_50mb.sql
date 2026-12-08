-- Increase diagnostic-materials bucket file size limit from 20MB to 50MB
UPDATE storage.buckets
SET file_size_limit = 52428800 -- 50MB
WHERE id = 'diagnostic-materials';
