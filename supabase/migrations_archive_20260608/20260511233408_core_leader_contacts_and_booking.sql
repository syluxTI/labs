-- =========================================================================
-- CORE — Stage-1 leader contacts + self-serve interview booking tokens.
--
-- Introduces a two-stage leader flow:
--   STAGE 1: core.leader_contacts — interview-only contact captured by
--            the owner after the dono entrevista. No auth user is created.
--            A core.booking_tokens row is issued so the contact can self-book
--            their entrevista with the cycle's CS via a public link.
--   STAGE 2: After the leader's entrevista is processed, staff calls
--            core-promote-leader-contact which finally bootstraps an
--            auth.users + shared.profiles + core.engagement_participants
--            row and sends the platform-access email.
--
-- core.meetings gains a nullable leader_contact_id so entrevista_lider
-- meetings can reference a contact (not an auth user) for stage 1.
-- =========================================================================

CREATE TABLE core.leader_contacts (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id            uuid NOT NULL REFERENCES core.engagements(id) ON DELETE CASCADE,
  full_name                text NOT NULL,
  email                    text NOT NULL,
  phone                    text,
  cargo                    text,
  status                   text NOT NULL DEFAULT 'pending_interview'
    CHECK (status IN ('pending_interview', 'interviewed', 'promoted', 'archived')),
  promoted_participant_id  uuid REFERENCES core.engagement_participants(id) ON DELETE SET NULL,
  added_by                 uuid NOT NULL REFERENCES auth.users(id),
  added_at                 timestamptz NOT NULL DEFAULT now(),
  removed_at               timestamptz,
  notes                    text,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_core_leader_contacts_engagement
  ON core.leader_contacts(engagement_id);

CREATE INDEX idx_core_leader_contacts_status
  ON core.leader_contacts(status) WHERE removed_at IS NULL;

CREATE UNIQUE INDEX uq_core_leader_contacts_engagement_email_active
  ON core.leader_contacts(engagement_id, lower(email))
  WHERE removed_at IS NULL;

CREATE TRIGGER set_updated_at_core_leader_contacts
  BEFORE UPDATE ON core.leader_contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE core.leader_contacts IS
  'Stage-1 leader interview contacts. NOT platform users. Captured by the owner after the dono entrevista. Promoted to core.engagement_participants in stage 2 by staff.';
COMMENT ON COLUMN core.leader_contacts.status IS
  'pending_interview -> interviewed (lider entrevista ready) -> promoted (auth user created) | archived (soft delete).';

CREATE TABLE core.booking_tokens (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token               text NOT NULL UNIQUE,
  purpose             text NOT NULL DEFAULT 'entrevista_lider'
    CHECK (purpose IN ('entrevista_lider')),
  leader_contact_id   uuid NOT NULL REFERENCES core.leader_contacts(id) ON DELETE CASCADE,
  engagement_id       uuid NOT NULL REFERENCES core.engagements(id) ON DELETE CASCADE,
  cycle_id            uuid NOT NULL REFERENCES core.cycles(id) ON DELETE CASCADE,
  host_user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  expires_at          timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  consumed_at         timestamptz,
  consumed_meeting_id uuid REFERENCES core.meetings(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_core_booking_tokens_contact ON core.booking_tokens(leader_contact_id);
CREATE INDEX idx_core_booking_tokens_pending ON core.booking_tokens(token) WHERE consumed_at IS NULL;

COMMENT ON TABLE core.booking_tokens IS
  'Public-URL tokens emailed to leader_contacts so they can self-book their entrevista with the cycle CS. One token per contact at creation time; consumed exactly once.';

ALTER TABLE core.meetings
  ADD COLUMN leader_contact_id uuid REFERENCES core.leader_contacts(id) ON DELETE SET NULL;

CREATE INDEX idx_core_meetings_leader_contact
  ON core.meetings(leader_contact_id) WHERE leader_contact_id IS NOT NULL;

ALTER TABLE core.meetings
  ADD CONSTRAINT core_meetings_entrevista_lider_contact_required
  CHECK (
    kind <> 'entrevista_lider'
    OR (leader_contact_id IS NOT NULL AND participant_user_id IS NULL)
  );

COMMENT ON COLUMN core.meetings.leader_contact_id IS
  'For kind=entrevista_lider, the stage-1 contact being interviewed. Mutually exclusive with participant_user_id for that kind.';

ALTER TABLE core.leader_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.leader_contacts: staff full access"
  ON core.leader_contacts
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

CREATE POLICY "core.leader_contacts: owner full access"
  ON core.leader_contacts
  FOR ALL
  USING (core.is_engagement_owner(auth.uid(), engagement_id))
  WITH CHECK (core.is_engagement_owner(auth.uid(), engagement_id));

CREATE POLICY "core.leader_contacts: leader read"
  ON core.leader_contacts
  FOR SELECT
  USING (core.is_engagement_leader(auth.uid(), engagement_id));

ALTER TABLE core.booking_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.booking_tokens: staff full access"
  ON core.booking_tokens
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

CREATE OR REPLACE FUNCTION core.compute_host_availability(
  host_uuid uuid,
  from_date date,
  until_date date
)
RETURNS TABLE (
  available_date date,
  start_time time,
  end_time time
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = core, public, pg_temp
AS $$
DECLARE
  slot record;
  d date;
  per_day_count int;
BEGIN
  FOR d IN
    SELECT generate_series(from_date, until_date, interval '1 day')::date
  LOOP
    IF extract(isodow FROM d) IN (6, 7) THEN
      CONTINUE;
    END IF;

    SELECT
      (SELECT count(*) FROM public.consulting_sessions s
        WHERE s.consultant_id = host_uuid
          AND s.session_date = d
          AND s.status IN ('scheduled', 'confirmed'))
      +
      (SELECT count(*) FROM core.meetings m
        WHERE m.consultant_user_id = host_uuid
          AND m.session_date = d
          AND m.status IN ('scheduled', 'confirmed'))
    INTO per_day_count;

    IF per_day_count >= 3 THEN
      CONTINUE;
    END IF;

    FOR slot IN
      SELECT * FROM (VALUES
        ('09:00'::time, '10:00'::time),
        ('11:00'::time, '12:00'::time),
        ('15:00'::time, '16:00'::time),
        ('17:30'::time, '18:30'::time)
      ) AS s(st, et)
    LOOP
      IF EXISTS (
        SELECT 1 FROM public.consulting_sessions s
        WHERE s.consultant_id = host_uuid
          AND s.session_date = d
          AND s.status IN ('scheduled', 'confirmed')
          AND NOT (slot.st >= s.end_time OR slot.et <= s.start_time)
      ) THEN
        CONTINUE;
      END IF;

      IF EXISTS (
        SELECT 1 FROM core.meetings m
        WHERE m.consultant_user_id = host_uuid
          AND m.session_date = d
          AND m.status IN ('scheduled', 'confirmed')
          AND NOT (slot.st >= m.end_time OR slot.et <= m.start_time)
      ) THEN
        CONTINUE;
      END IF;

      IF EXISTS (
        SELECT 1 FROM public.consultant_blocked_times b
        WHERE b.consultant_id = host_uuid
          AND b.block_date = d
          AND NOT (slot.st >= b.end_time OR slot.et <= b.start_time)
      ) THEN
        CONTINUE;
      END IF;

      available_date := d;
      start_time := slot.st;
      end_time := slot.et;
      RETURN NEXT;
    END LOOP;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION core.compute_host_availability(uuid, date, date) TO service_role;

COMMENT ON FUNCTION core.compute_host_availability(uuid, date, date) IS
  'Returns available 4-slot-per-day windows for a host user across consulting_sessions + core.meetings + blocked times. Used by the public Core booking page via service_role edge fn.';
