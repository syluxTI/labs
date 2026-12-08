-- Rename revenue columns to remove year-specific naming.
-- Idempotent so the next prod deploy is a no-op (these renames have
-- already been applied there); the file was renamed from
-- 20260306120000_rename_revenue_columns.sql to 20260306120001 so it
-- doesn't collide with the timestamp of
-- 20260306120000_add_executive_and_timeline_reports.sql.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'companies'
      AND column_name = 'monthly_revenue_2025'
  ) THEN
    ALTER TABLE companies RENAME COLUMN monthly_revenue_2025 TO current_monthly_revenue;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'companies'
      AND column_name = 'projected_revenue_2026'
  ) THEN
    ALTER TABLE companies RENAME COLUMN projected_revenue_2026 TO projected_annual_revenue;
  END IF;
END $$;
