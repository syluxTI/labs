-- Add 'match' to the product_name enum used by shared.product_access /
-- shared.product_plans / shared.user_entitlements.
--
-- Kept in its own migration because ALTER TYPE ... ADD VALUE cannot be used
-- within the same transaction as the new value (Postgres requires a commit
-- between adding the value and referencing it). Follow-up migration
-- 20260523234224_match_product_registration.sql consumes the new value to
-- seed the plan and backfill product_access.
--
-- Mirrors the pattern from 20260416140000_core_enum_value.sql.

ALTER TYPE public.product_name ADD VALUE IF NOT EXISTS 'match';
