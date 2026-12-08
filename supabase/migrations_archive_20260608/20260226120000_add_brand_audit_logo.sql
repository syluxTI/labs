-- Add logo_storage_path column to brand_audit_sessions
-- Logo files are stored in the existing "diagnostic-materials" bucket
ALTER TABLE brand_audit_sessions ADD COLUMN logo_storage_path TEXT;
