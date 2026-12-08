-- Maestro: rich profile fields per business and per product.
--
-- Until now, business-level data (segment, revenue, social handles, pain
-- points, etc.) and product-level data (description, average ticket) lived
-- as single columns on `maestro.business_profiles`. That's fine while every
-- user has exactly one business + one product, but Pro / Business plans
-- give paid users multiple of each — secondary businesses / products had no
-- way to carry their own data.
--
-- This migration:
--   1. Adds business-level columns to `maestro.businesses`
--   2. Adds product-level columns to `maestro.products`
--   3. Backfills the primary business + primary product with the values
--      currently stored on business_profiles for each user, so every paid
--      user starts the new flow with their existing data already in place.
--   4. Adds BEFORE INSERT triggers that auto-flip is_primary=true for the
--      first business per user and the first product per business — fixes
--      the bug where the existing partial unique index allowed zero
--      primaries when a user created their first row via the new UI.
--
-- business_profiles is NOT dropped. The user-level columns (full_name,
-- email, phone, profile_edits_used, accepted_terms_at, instagram_personal,
-- linkedin_personal, tiktok_personal) stay there because they aren't
-- per-business. The legacy business-level columns stay too for now —
-- a follow-up pass can drop them once every read-site is updated.

-- ── 1. Rich business-level columns ──────────────────────────────────────────
ALTER TABLE maestro.businesses
  ADD COLUMN IF NOT EXISTS segment                  TEXT,
  ADD COLUMN IF NOT EXISTS years_in_business        INTEGER,
  ADD COLUMN IF NOT EXISTS number_employees         INTEGER,
  ADD COLUMN IF NOT EXISTS current_monthly_revenue  TEXT, -- revenue brackets, matches business_profiles
  ADD COLUMN IF NOT EXISTS projected_annual_revenue NUMERIC,
  ADD COLUMN IF NOT EXISTS has_partners             BOOLEAN,
  ADD COLUMN IF NOT EXISTS main_pain_points         TEXT,
  ADD COLUMN IF NOT EXISTS maestro_expectations     TEXT,
  ADD COLUMN IF NOT EXISTS website                  TEXT,
  ADD COLUMN IF NOT EXISTS instagram_enterprise     TEXT,
  ADD COLUMN IF NOT EXISTS linkedin_company         TEXT,
  ADD COLUMN IF NOT EXISTS tiktok_enterprise        TEXT;

COMMENT ON COLUMN maestro.businesses.segment IS
  'Business segment, mirrors maestro.business_profiles.segment for the primary, distinct per business otherwise.';
COMMENT ON COLUMN maestro.businesses.current_monthly_revenue IS
  'Revenue bracket label (TEXT) matching the dropdown options on the cadastro form.';
COMMENT ON COLUMN maestro.businesses.instagram_enterprise IS
  'Business Instagram handle. Personal handles stay on maestro.business_profiles since they belong to the user, not the business.';

-- ── 2. Rich product-level columns ───────────────────────────────────────────
ALTER TABLE maestro.products
  ADD COLUMN IF NOT EXISTS description    TEXT,
  ADD COLUMN IF NOT EXISTS average_ticket NUMERIC;

COMMENT ON COLUMN maestro.products.description IS
  'Free-form description of the product / service. Replaces business_profiles.main_product for paid users with multiple products.';
COMMENT ON COLUMN maestro.products.average_ticket IS
  'Per-product average ticket in BRL. Replaces business_profiles.average_ticket for paid users with multiple products.';

-- ── 3. Backfill primaries from business_profiles ────────────────────────────
-- Each paid user has at most one is_primary=true business and at most one
-- is_primary=true product (enforced by the existing partial unique indexes).
-- For those primaries we copy the legacy single-row values so the user's
-- existing data shows up in the new per-target columns immediately.
UPDATE maestro.businesses b
SET segment                  = bp.segment,
    years_in_business        = bp.years_in_business,
    number_employees         = bp.number_employees,
    current_monthly_revenue  = bp.current_monthly_revenue,
    projected_annual_revenue = bp.projected_annual_revenue,
    has_partners             = bp.has_partners,
    main_pain_points         = bp.main_pain_points,
    maestro_expectations     = bp.maestro_expectations,
    website                  = bp.website,
    instagram_enterprise     = bp.instagram_enterprise,
    linkedin_company         = bp.linkedin_company,
    tiktok_enterprise        = bp.tiktok_enterprise
FROM maestro.business_profiles bp
WHERE bp.user_id = b.user_id
  AND b.is_primary = true;

UPDATE maestro.products p
SET description    = bp.main_product,
    average_ticket = bp.average_ticket
FROM maestro.business_profiles bp
WHERE bp.user_id = p.user_id
  AND p.is_primary = true;

-- ── 4. Auto-promote the first business per user / first product per business
-- The existing partial unique indexes (one is_primary=true per user / per
-- business) prevent duplicates but don't ensure at least one primary. The
-- migration backfill set the seeded primaries; from now on, every fresh
-- INSERT auto-flips is_primary=true if the parent group has no primary yet.

CREATE OR REPLACE FUNCTION maestro.tg_set_first_business_primary()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_primary IS NOT TRUE
     AND NOT EXISTS (
       SELECT 1
         FROM maestro.businesses
        WHERE user_id    = NEW.user_id
          AND is_primary = true
     ) THEN
    NEW.is_primary := true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_first_business_primary
  BEFORE INSERT ON maestro.businesses
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_set_first_business_primary();

CREATE OR REPLACE FUNCTION maestro.tg_set_first_product_primary()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_primary IS NOT TRUE
     AND NOT EXISTS (
       SELECT 1
         FROM maestro.products
        WHERE business_id = NEW.business_id
          AND is_primary  = true
     ) THEN
    NEW.is_primary := true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_first_product_primary
  BEFORE INSERT ON maestro.products
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_set_first_product_primary();
