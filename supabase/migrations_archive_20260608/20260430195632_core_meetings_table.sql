
-- core.meetings — Google Meet–backed interview/meeting sessions for the CORE
-- product. Mirrors the consulting_sessions pattern from Vanguard but lives
-- in the core schema with engagement-scoped RLS.

CREATE TABLE core.meetings (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id                 uuid NOT NULL REFERENCES core.cycles(id) ON DELETE CASCADE,
  engagement_id            uuid NOT NULL REFERENCES core.engagements(id) ON DELETE CASCADE,
  kind                     text NOT NULL
    CHECK (kind IN ('entrevista_dono', 'entrevista_lider', 'reuniao_quinzenal', 'devolutiva', 'consolidacao', 'other')),
  pilar                    text
    CHECK (pilar IS NULL OR pilar IN ('gestao', 'pessoas', 'operacao', 'receita')),
  title                    text NOT NULL,
  participant_user_id      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  consultant_user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  session_date             date NOT NULL,
  start_time               time NOT NULL,
  end_time                 time NOT NULL,
  status                   text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show')),
  meeting_url              text,
  meeting_code             text,
  google_calendar_event_id text,
  notes                    text,
  recording_url            text,
  scheduled_by             uuid NOT NULL REFERENCES auth.users(id),
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_core_meetings_cycle ON core.meetings(cycle_id);
CREATE INDEX idx_core_meetings_engagement ON core.meetings(engagement_id);
CREATE INDEX idx_core_meetings_consultant_date ON core.meetings(consultant_user_id, session_date);
CREATE INDEX idx_core_meetings_participant ON core.meetings(participant_user_id) WHERE participant_user_id IS NOT NULL;

COMMENT ON TABLE core.meetings IS
  'Google Meet–backed scheduled meetings inside a CORE cycle. kind discriminates entrevista_dono / entrevista_lider / reuniao_quinzenal / devolutiva / consolidacao. meeting_url is filled by the core-create-meeting edge function.';

ALTER TABLE core.meetings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.meetings: staff full access"
  ON core.meetings
  FOR ALL
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

CREATE POLICY "core.meetings: owner full access"
  ON core.meetings
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM core.engagements e
      WHERE e.id = core.meetings.engagement_id
        AND e.owner_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM core.engagements e
      WHERE e.id = core.meetings.engagement_id
        AND e.owner_user_id = auth.uid()
    )
  );

CREATE POLICY "core.meetings: leader read"
  ON core.meetings
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM core.engagement_participants p
      WHERE p.engagement_id = core.meetings.engagement_id
        AND p.user_id = auth.uid()
        AND p.active
    )
  );

CREATE POLICY "core.meetings: leader own"
  ON core.meetings
  FOR UPDATE
  USING (participant_user_id = auth.uid())
  WITH CHECK (participant_user_id = auth.uid());
;
