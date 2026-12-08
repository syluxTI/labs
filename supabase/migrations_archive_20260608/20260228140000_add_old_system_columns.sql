-- Add columns from old system CSVs (vanguard_companies.csv, vanguard_contacts.csv)
-- All nullable TEXT for flexibility — data comes from free-form Typeform responses.

-- ── companies: 10 new columns ──────────────────────────────────────────────

ALTER TABLE companies ADD COLUMN IF NOT EXISTS instagram_handle       TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS years_in_business      TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS business_units         TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS has_partners           TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS services_description   TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS monthly_revenue_2025   TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS projected_revenue_2026 TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS main_pain_points       TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS vanguard_expectations  TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS average_ticket         TEXT;

-- ── company_contacts: 6 new columns ────────────────────────────────────────

ALTER TABLE company_contacts ADD COLUMN IF NOT EXISTS instagram_handle  TEXT;
ALTER TABLE company_contacts ADD COLUMN IF NOT EXISTS birth_date        TEXT;
ALTER TABLE company_contacts ADD COLUMN IF NOT EXISTS address           TEXT;
ALTER TABLE company_contacts ADD COLUMN IF NOT EXISTS marital_status    TEXT;
ALTER TABLE company_contacts ADD COLUMN IF NOT EXISTS children          TEXT;
ALTER TABLE company_contacts ADD COLUMN IF NOT EXISTS profile_photo_url TEXT;
