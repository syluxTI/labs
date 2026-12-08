
-- =============================================
-- RENAME TABLES: Apply diagnostic_* namespace
-- =============================================

-- 1. Rename tables
ALTER TABLE public.diagnostics RENAME TO diagnostic_templates;
ALTER TABLE public.blocks RENAME TO diagnostic_blocks;
ALTER TABLE public.questions RENAME TO diagnostic_questions;
ALTER TABLE public.block_scores RENAME TO diagnostic_block_scores;
