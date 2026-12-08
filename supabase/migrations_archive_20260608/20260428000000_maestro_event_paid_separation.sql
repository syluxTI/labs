-- Maestro: clean separation between event attendees and paid (admin-granted) subscribers.
--
-- Wave 1 used a soft discriminator (`enrolled_via_event IS NULL` for paid users).
-- This migration moves to a hard separation: event users live in
-- `maestro.attendee_profiles` (with NOT NULL event link), paid users live in
-- the new `maestro.paid_subscribers` table, and a constraint trigger forbids a
-- single user from existing in both tables.
--
-- Also folds the legacy global `retry_bonus_granted` boolean into a per-event
-- array (`retry_bonus_event_ids`), since each event now controls its own
-- retentativa bônus.

-- 1. Backfill the 322 legacy attendee_profiles (rows with NULL enrolled_via_event)
--    to the existing Turbo event so attendee_profiles can become "event-only".
--    Confirmed by the user: those 322 rows are all from the Maestro showcase /
--    Turbo cohort.
UPDATE maestro.attendee_profiles
SET enrolled_via_event = '1af4c23d-f1fa-47fa-94d5-62a052b7c5f1'
WHERE enrolled_via_event IS NULL;

-- 2. Lock attendee_profiles to event users only.
ALTER TABLE maestro.attendee_profiles
  ALTER COLUMN enrolled_via_event SET NOT NULL;

-- 3. Paid subscribers — admin metadata + the same business columns
--    attendee_profiles has, so analyses (Instagram/website/linkedin/google
--    reviews/tiktok) can read a paid user's saved handles without dual-source
--    branching at every read site.
CREATE TABLE maestro.paid_subscribers (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  company_name TEXT,
  segment TEXT,
  main_product TEXT,
  years_in_business INTEGER,
  number_employees INTEGER,
  current_monthly_revenue NUMERIC,
  projected_annual_revenue NUMERIC,
  average_ticket NUMERIC,
  has_partners BOOLEAN,
  main_pain_points TEXT,
  maestro_expectations TEXT,
  website TEXT,
  instagram_enterprise TEXT,
  instagram_personal TEXT,
  linkedin_personal TEXT,
  linkedin_company TEXT,
  tiktok_enterprise TEXT,
  tiktok_personal TEXT,
  profile_edits_used INTEGER NOT NULL DEFAULT 0,
  accepted_terms_at TIMESTAMPTZ, -- nullable: paid users may not have accepted via UI yet
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_maestro_paid_email ON maestro.paid_subscribers (lower(email));

ALTER TABLE maestro.paid_subscribers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own paid profile"
  ON maestro.paid_subscribers FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users update own paid profile"
  ON maestro.paid_subscribers FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Admins read all paid profiles"
  ON maestro.paid_subscribers FOR SELECT
  USING (maestro.is_admin());

CREATE POLICY "Admins manage paid profiles"
  ON maestro.paid_subscribers FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());

CREATE OR REPLACE FUNCTION maestro.paid_subscribers_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_paid_subscribers_touch_updated_at
  BEFORE UPDATE ON maestro.paid_subscribers
  FOR EACH ROW EXECUTE FUNCTION maestro.paid_subscribers_touch_updated_at();

-- 4. XOR enforcement — a user must not exist in both attendee_profiles and
--    paid_subscribers. Constraint trigger so the check survives concurrent
--    inserts (DEFERRABLE INITIALLY DEFERRED lets a transaction rearrange
--    rows across the two tables atomically if we ever need a "convert" RPC).
CREATE OR REPLACE FUNCTION maestro.check_user_single_profile()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'attendee_profiles' THEN
    IF EXISTS (SELECT 1 FROM maestro.paid_subscribers WHERE user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'User % already exists in paid_subscribers; cannot also be an event attendee.', NEW.user_id
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'paid_subscribers' THEN
    IF EXISTS (SELECT 1 FROM maestro.attendee_profiles WHERE user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'User % already exists in attendee_profiles; cannot also be a paid subscriber.', NEW.user_id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_attendee_xor_paid
  AFTER INSERT OR UPDATE OF user_id ON maestro.attendee_profiles
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION maestro.check_user_single_profile();

CREATE CONSTRAINT TRIGGER trg_paid_xor_attendee
  AFTER INSERT OR UPDATE OF user_id ON maestro.paid_subscribers
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION maestro.check_user_single_profile();

-- 5. Per-event retentativa bônus. Replaces the global boolean
--    `retry_bonus_granted` with an array of event IDs.
ALTER TABLE maestro.program_state
  ADD COLUMN retry_bonus_event_ids UUID[] NOT NULL DEFAULT '{}'::UUID[];

-- Backfill: if the global flag was on, propagate the bonus to every currently
-- active event so nobody silently loses their retry mid-flight.
UPDATE maestro.program_state ps
SET retry_bonus_event_ids = COALESCE(
      (SELECT array_agg(e.id) FROM maestro.enrollment_events e WHERE e.active),
      '{}'::UUID[]
    )
WHERE ps.retry_bonus_granted = true;

CREATE OR REPLACE FUNCTION maestro.toggle_event_retry_bonus(
  target_event_id UUID,
  granted BOOLEAN
)
RETURNS UUID[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = maestro, public, pg_temp
AS $$
DECLARE
  result UUID[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change retry bonus';
  END IF;

  UPDATE maestro.program_state
  SET retry_bonus_event_ids = CASE
        WHEN granted THEN (
          SELECT array_agg(DISTINCT x)
          FROM unnest(array_append(retry_bonus_event_ids, target_event_id)) x
        )
        ELSE array_remove(retry_bonus_event_ids, target_event_id)
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING retry_bonus_event_ids INTO result;

  RETURN COALESCE(result, '{}'::UUID[]);
END;
$$;

GRANT EXECUTE ON FUNCTION maestro.toggle_event_retry_bonus(UUID, BOOLEAN) TO authenticated;

-- 6. Drop the legacy global pieces. After this point retentativa is per-event.
DROP FUNCTION IF EXISTS maestro.set_retry_bonus_granted(BOOLEAN);
ALTER TABLE maestro.program_state DROP COLUMN retry_bonus_granted;

-- 7. RLS: let Maestro admins read/manage product_access for product='maestro'.
--    Today's policies on shared.product_access only let Vanguard admins/directors
--    see all rows; that meant a Maestro admin who isn't also a Vanguard admin
--    (e.g., the consultoria account) couldn't load the admin user lists or revoke
--    access from /maestro/admin/usuarios. Scope the new policy to product='maestro'
--    so Maestro admins still can't see/touch other products' entitlements.
CREATE POLICY "Maestro admins can view maestro product access"
  ON shared.product_access FOR SELECT
  USING (product = 'maestro' AND maestro.is_admin());

CREATE POLICY "Maestro admins can update maestro product access"
  ON shared.product_access FOR UPDATE
  USING (product = 'maestro' AND maestro.is_admin())
  WITH CHECK (product = 'maestro' AND maestro.is_admin());

COMMENT ON TABLE maestro.paid_subscribers IS
  'Paid / admin-granted Maestro users. Mutually exclusive with maestro.attendee_profiles (enforced by check_user_single_profile trigger).';
COMMENT ON COLUMN maestro.program_state.retry_bonus_event_ids IS
  'Events with retentativa bônus active. Students enrolled via one of these events get +1 attempt on each activity.';
