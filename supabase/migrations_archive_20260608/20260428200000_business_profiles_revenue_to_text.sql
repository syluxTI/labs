-- Change `business_profiles.current_monthly_revenue` from numeric → text.
--
-- The form has always collected this field as one of the REVENUE_BRACKETS
-- labels ("R$ 10 mil – R$ 30 mil", etc.), but the column was numeric, so
-- the bracket string was either:
--   - stripped to NULL by readNum() in maestro-enroll (event signups), or
--   - rejected by Postgres on direct UPDATEs from the editar-dados form.
-- That's why every existing row currently has NULL here.
--
-- Switching the column to text lets us save the bracket as-is. Downstream
-- activities (audit-10d, mkt-dashboard, maestro-playbook) read this field
-- for AI prompt context — a categorical bracket is more useful than the
-- midpoint number we'd otherwise have to invent.
--
-- Pre-migration check (queried 2026-04-28): 414 rows total, 0 with a
-- non-null value. So no USING cast / data-preservation logic is needed.

ALTER TABLE maestro.business_profiles
  ALTER COLUMN current_monthly_revenue TYPE text USING NULL;

COMMENT ON COLUMN maestro.business_profiles.current_monthly_revenue IS
  'Revenue bracket label from REVENUE_BRACKETS (e.g., "R$ 10 mil – R$ 30 mil"). Categorical, not a numeric amount.';
