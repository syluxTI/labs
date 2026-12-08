-- Maestro: class-table inheritance refactor.
--
-- Migrates from "two sister tables with mirrored columns + XOR" (the prior
-- 2026-04-28 separation migration) to "shared profile + thin cohort extension
-- tables" — the long-term schema:
--
--   maestro.business_profiles      ← all 22 business columns, ONE source of truth
--   maestro.event_enrollments      ← (user_id, event_id, enrolled_at)
--   maestro.paid_subscriptions     ← (user_id, granted_at, granted_by, notes)
--
-- A user has exactly one business_profiles row plus exactly one of
-- event_enrollments OR paid_subscriptions (XOR via constraint trigger).
--
-- Why now: paid_subscribers is still empty in prod (zero paid users yet).
-- Doing this before paid users start landing avoids a second data migration
-- later, deletes the polymorphic-fallback helpers we just added, and makes
-- adding future cohorts (trial, partner, comp) cheap.

-- 1. Drop the previous cross-table XOR triggers — we're about to restructure
--    the tables they protect.
DROP TRIGGER IF EXISTS trg_attendee_xor_paid ON maestro.attendee_profiles;
DROP TRIGGER IF EXISTS trg_paid_xor_attendee ON maestro.paid_subscribers;
DROP FUNCTION IF EXISTS maestro.check_user_single_profile();

-- 2. Create the event cohort extension table.
CREATE TABLE maestro.event_enrollments (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES maestro.enrollment_events(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_maestro_event_enrollments_event ON maestro.event_enrollments (event_id);

ALTER TABLE maestro.event_enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own enrollment"
  ON maestro.event_enrollments FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins read all enrollments"
  ON maestro.event_enrollments FOR SELECT
  USING (maestro.is_admin());

CREATE POLICY "Admins manage enrollments"
  ON maestro.event_enrollments FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());

-- 3. Migrate event-cohort metadata. After the prior separation migration
--    every attendee_profiles row has enrolled_via_event NOT NULL, so this
--    one-shot copy is complete and idempotent (PK is user_id).
INSERT INTO maestro.event_enrollments (user_id, event_id, enrolled_at)
SELECT user_id, enrolled_via_event, created_at
FROM maestro.attendee_profiles;

-- 4. Drop the cohort column from the profile table — its data is safe in
--    event_enrollments now. The FK to enrollment_events and any index on
--    this column are dropped automatically by Postgres.
ALTER TABLE maestro.attendee_profiles DROP COLUMN enrolled_via_event;

-- 5. Rename attendee_profiles → business_profiles. Postgres preserves RLS
--    policies, indexes, the user_id FK, and the touch-updated_at trigger
--    automatically; we just rename them for clarity below.
ALTER TABLE maestro.attendee_profiles RENAME TO business_profiles;
ALTER FUNCTION maestro.attendee_profiles_touch_updated_at() RENAME TO business_profiles_touch_updated_at;
ALTER TRIGGER trg_attendee_profiles_touch_updated_at ON maestro.business_profiles
  RENAME TO trg_business_profiles_touch_updated_at;
ALTER INDEX maestro.idx_maestro_attendee_profiles_email
  RENAME TO idx_maestro_business_profiles_email;

ALTER POLICY "Users can read own attendee profile" ON maestro.business_profiles
  RENAME TO "Users read own business profile";
ALTER POLICY "Users can update own attendee profile" ON maestro.business_profiles
  RENAME TO "Users update own business profile";
ALTER POLICY "Admins can read all attendee profiles" ON maestro.business_profiles
  RENAME TO "Admins read all business profiles";

-- 6. Make accepted_terms_at nullable. Paid users created via
--    maestro-admin-grant don't go through the enrollment form, so they accept
--    ToS later in-app. Existing 413 rows keep their non-NULL values.
ALTER TABLE maestro.business_profiles
  ALTER COLUMN accepted_terms_at DROP NOT NULL;

-- 7. Create the paid cohort extension table.
CREATE TABLE maestro.paid_subscriptions (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE maestro.paid_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own paid subscription"
  ON maestro.paid_subscriptions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins read all paid subscriptions"
  ON maestro.paid_subscriptions FOR SELECT
  USING (maestro.is_admin());

CREATE POLICY "Admins manage paid subscriptions"
  ON maestro.paid_subscriptions FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());

-- 8. Migrate paid_subscribers (currently 0 rows in prod, but the SQL is safe
--    on any environment). Step 8a copies the business columns into the new
--    shared table, skipping any user_id already present (defensive — the
--    prior XOR trigger should have made overlap impossible). Step 8b copies
--    the admin-metadata columns into paid_subscriptions.
INSERT INTO maestro.business_profiles (
  user_id, email, full_name, phone, company_name, segment, main_product,
  years_in_business, number_employees, current_monthly_revenue,
  projected_annual_revenue, average_ticket, has_partners, main_pain_points,
  maestro_expectations, website, instagram_enterprise, instagram_personal,
  linkedin_personal, linkedin_company, tiktok_enterprise, tiktok_personal,
  profile_edits_used, accepted_terms_at, created_at, updated_at
)
SELECT
  ps.user_id, ps.email, ps.full_name, ps.phone, ps.company_name, ps.segment, ps.main_product,
  ps.years_in_business, ps.number_employees, ps.current_monthly_revenue,
  ps.projected_annual_revenue, ps.average_ticket, ps.has_partners, ps.main_pain_points,
  ps.maestro_expectations, ps.website, ps.instagram_enterprise, ps.instagram_personal,
  ps.linkedin_personal, ps.linkedin_company, ps.tiktok_enterprise, ps.tiktok_personal,
  ps.profile_edits_used, ps.accepted_terms_at, ps.created_at, ps.updated_at
FROM maestro.paid_subscribers ps
WHERE NOT EXISTS (
  SELECT 1 FROM maestro.business_profiles bp WHERE bp.user_id = ps.user_id
);

INSERT INTO maestro.paid_subscriptions (user_id, granted_at, granted_by, notes, created_at)
SELECT user_id, granted_at, granted_by, notes, created_at
FROM maestro.paid_subscribers;

-- 9. Drop the old paid_subscribers table and its updated_at helper.
DROP TABLE maestro.paid_subscribers;
DROP FUNCTION IF EXISTS maestro.paid_subscribers_touch_updated_at();

-- 10. New XOR enforcement on the thin extension tables. Same pattern as
--     before (constraint trigger, deferrable so a future "convert" RPC can
--     swap a user's cohort in a single transaction), but now operating on
--     small metadata rows instead of mirrored 22-column tables.
CREATE OR REPLACE FUNCTION maestro.check_user_single_cohort()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'event_enrollments' THEN
    IF EXISTS (SELECT 1 FROM maestro.paid_subscriptions WHERE user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'User % already has a paid subscription; cannot also be an event attendee.', NEW.user_id
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'paid_subscriptions' THEN
    IF EXISTS (SELECT 1 FROM maestro.event_enrollments WHERE user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'User % is already an event attendee; cannot also have a paid subscription.', NEW.user_id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_event_xor_paid
  AFTER INSERT OR UPDATE OF user_id ON maestro.event_enrollments
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION maestro.check_user_single_cohort();

CREATE CONSTRAINT TRIGGER trg_paid_xor_event
  AFTER INSERT OR UPDATE OF user_id ON maestro.paid_subscriptions
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION maestro.check_user_single_cohort();

-- 11. Documentation comments.
COMMENT ON TABLE maestro.business_profiles IS
  'Single source of truth for a Maestro user''s business profile (company, social handles, pain points, etc.). Cohort metadata lives in event_enrollments or paid_subscriptions.';
COMMENT ON TABLE maestro.event_enrollments IS
  'Cohort metadata: a Maestro user enrolled via a specific event. Mutually exclusive with paid_subscriptions (XOR via constraint trigger).';
COMMENT ON TABLE maestro.paid_subscriptions IS
  'Cohort metadata: a Maestro user provisioned by an admin (paid / direct). Mutually exclusive with event_enrollments.';
