-- Turing Test Event: live stage dynamic where 3 human consultors + AI impostors
-- chat 1-on-1 with up to 600 clients. Most clients are routed to AI; a small
-- quota (default 3 per human) is routed to real consultors. Audio from the AI
-- mirrors the stage: when a human consultor sends audio, the AI for that
-- persona replies with audio (via ElevenLabs TTS) for a short window.

---------------------------------------------------------------------
-- 1. turing_events
---------------------------------------------------------------------
CREATE TABLE public.turing_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'open', 'closed', 'revealed')),
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  reveal_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_turing_events_status ON public.turing_events (status);

ALTER TABLE public.turing_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff manage turing events"
  ON public.turing_events FOR ALL TO authenticated
  USING (is_internal_staff(auth.uid()))
  WITH CHECK (is_internal_staff(auth.uid()));

---------------------------------------------------------------------
-- 2. turing_personas
---------------------------------------------------------------------
CREATE TABLE public.turing_personas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.turing_events(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  system_prompt TEXT NOT NULL,
  human_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  human_capacity INTEGER NOT NULL DEFAULT 3 CHECK (human_capacity >= 0),
  elevenlabs_voice_id TEXT,
  audio_mode_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_turing_personas_event ON public.turing_personas (event_id);
CREATE INDEX idx_turing_personas_human_user ON public.turing_personas (human_user_id)
  WHERE human_user_id IS NOT NULL;

ALTER TABLE public.turing_personas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.turing_personas REPLICA IDENTITY FULL;

CREATE POLICY "Staff manage personas"
  ON public.turing_personas FOR ALL TO authenticated
  USING (is_internal_staff(auth.uid()))
  WITH CHECK (is_internal_staff(auth.uid()));

---------------------------------------------------------------------
-- 3. turing_participants
---------------------------------------------------------------------
CREATE TABLE public.turing_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.turing_events(id) ON DELETE CASCADE,
  client_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  persona_id UUID NOT NULL REFERENCES public.turing_personas(id) ON DELETE RESTRICT,
  mode TEXT NOT NULL CHECK (mode IN ('human', 'ai')),
  routed_human_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ,
  UNIQUE (event_id, client_user_id),
  CHECK (
    (mode = 'human' AND routed_human_user_id IS NOT NULL)
    OR (mode = 'ai' AND routed_human_user_id IS NULL)
  )
);

CREATE INDEX idx_turing_participants_event ON public.turing_participants (event_id);
CREATE INDEX idx_turing_participants_client ON public.turing_participants (client_user_id);
CREATE INDEX idx_turing_participants_routed_human ON public.turing_participants (routed_human_user_id)
  WHERE routed_human_user_id IS NOT NULL;

ALTER TABLE public.turing_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff manage all participants"
  ON public.turing_participants FOR ALL TO authenticated
  USING (is_internal_staff(auth.uid()))
  WITH CHECK (is_internal_staff(auth.uid()));

CREATE POLICY "Clients read own participation"
  ON public.turing_participants FOR SELECT TO authenticated
  USING (client_user_id = auth.uid());

CREATE POLICY "Consultors read participants routed to them"
  ON public.turing_participants FOR SELECT TO authenticated
  USING (routed_human_user_id = auth.uid());

CREATE POLICY "Clients read events they participate in"
  ON public.turing_events FOR SELECT TO authenticated
  USING (
    id IN (
      SELECT event_id FROM public.turing_participants
      WHERE client_user_id = auth.uid()
    )
  );

CREATE POLICY "Clients read personas in their event"
  ON public.turing_personas FOR SELECT TO authenticated
  USING (
    event_id IN (
      SELECT event_id FROM public.turing_participants
      WHERE client_user_id = auth.uid()
    )
  );

---------------------------------------------------------------------
-- 4. turing_messages
---------------------------------------------------------------------
CREATE TABLE public.turing_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES public.turing_participants(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('client', 'responder')),
  content TEXT,
  audio_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT turing_messages_content_or_audio
    CHECK (content IS NOT NULL OR audio_path IS NOT NULL)
);

CREATE INDEX idx_turing_messages_participant_created
  ON public.turing_messages (participant_id, created_at DESC);

ALTER TABLE public.turing_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.turing_messages REPLICA IDENTITY FULL;

CREATE POLICY "Staff manage all messages"
  ON public.turing_messages FOR ALL TO authenticated
  USING (is_internal_staff(auth.uid()))
  WITH CHECK (is_internal_staff(auth.uid()));

CREATE POLICY "Clients read own thread"
  ON public.turing_messages FOR SELECT TO authenticated
  USING (
    participant_id IN (
      SELECT id FROM public.turing_participants
      WHERE client_user_id = auth.uid()
    )
  );

CREATE POLICY "Clients send in own thread"
  ON public.turing_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_type = 'client'
    AND participant_id IN (
      SELECT id FROM public.turing_participants
      WHERE client_user_id = auth.uid()
    )
  );

CREATE POLICY "Consultors read own queue"
  ON public.turing_messages FOR SELECT TO authenticated
  USING (
    participant_id IN (
      SELECT id FROM public.turing_participants
      WHERE routed_human_user_id = auth.uid()
    )
  );

CREATE POLICY "Consultors reply in own queue"
  ON public.turing_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_type = 'responder'
    AND participant_id IN (
      SELECT id FROM public.turing_participants
      WHERE routed_human_user_id = auth.uid() AND mode = 'human'
    )
  );

---------------------------------------------------------------------
-- 5. turing_participant_state
---------------------------------------------------------------------
CREATE TABLE public.turing_participant_state (
  participant_id UUID PRIMARY KEY
    REFERENCES public.turing_participants(id) ON DELETE CASCADE,
  responder_typing BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.turing_participant_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.turing_participant_state REPLICA IDENTITY FULL;

CREATE POLICY "Staff manage participant state"
  ON public.turing_participant_state FOR ALL TO authenticated
  USING (is_internal_staff(auth.uid()))
  WITH CHECK (is_internal_staff(auth.uid()));

CREATE POLICY "Clients read own participant state"
  ON public.turing_participant_state FOR SELECT TO authenticated
  USING (
    participant_id IN (
      SELECT id FROM public.turing_participants
      WHERE client_user_id = auth.uid()
    )
  );

CREATE POLICY "Consultors read state of own queue"
  ON public.turing_participant_state FOR SELECT TO authenticated
  USING (
    participant_id IN (
      SELECT id FROM public.turing_participants
      WHERE routed_human_user_id = auth.uid()
    )
  );

---------------------------------------------------------------------
-- 6. turing_tts_quota + RPC
---------------------------------------------------------------------
CREATE TABLE public.turing_tts_quota (
  window_start TIMESTAMPTZ PRIMARY KEY,
  calls_used INTEGER NOT NULL DEFAULT 0,
  max_calls INTEGER NOT NULL DEFAULT 500
);

ALTER TABLE public.turing_tts_quota ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read quota"
  ON public.turing_tts_quota FOR SELECT TO authenticated
  USING (is_internal_staff(auth.uid()));

CREATE OR REPLACE FUNCTION public.turing_tts_quota_consume(
  p_window TIMESTAMPTZ,
  p_max INTEGER DEFAULT 500
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_used INTEGER;
BEGIN
  INSERT INTO public.turing_tts_quota (window_start, calls_used, max_calls)
  VALUES (p_window, 1, p_max)
  ON CONFLICT (window_start) DO UPDATE
    SET calls_used = turing_tts_quota.calls_used + 1
    WHERE turing_tts_quota.calls_used < turing_tts_quota.max_calls
  RETURNING calls_used INTO v_used;

  RETURN v_used IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.turing_tts_quota_consume(TIMESTAMPTZ, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.turing_tts_quota_consume(TIMESTAMPTZ, INTEGER) TO service_role;

---------------------------------------------------------------------
-- 7. turing-audio storage bucket
---------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'turing-audio',
  'turing-audio',
  false,
  26214400,
  ARRAY[
    'audio/webm',
    'audio/mp4',
    'audio/ogg',
    'audio/mpeg',
    'audio/wav'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Staff full access on turing-audio"
ON storage.objects FOR ALL TO authenticated
USING (bucket_id = 'turing-audio' AND is_internal_staff(auth.uid()))
WITH CHECK (bucket_id = 'turing-audio' AND is_internal_staff(auth.uid()));

CREATE POLICY "Clients upload to own participant folder"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'turing-audio'
  AND (storage.foldername(name))[2] IN (
    SELECT id::text FROM public.turing_participants
    WHERE client_user_id = auth.uid()
  )
);

CREATE POLICY "Clients read own participant folder"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'turing-audio'
  AND (storage.foldername(name))[2] IN (
    SELECT id::text FROM public.turing_participants
    WHERE client_user_id = auth.uid()
  )
);

CREATE POLICY "Consultors upload in own queue"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'turing-audio'
  AND (storage.foldername(name))[2] IN (
    SELECT id::text FROM public.turing_participants
    WHERE routed_human_user_id = auth.uid() AND mode = 'human'
  )
);

CREATE POLICY "Consultors read own queue folders"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'turing-audio'
  AND (storage.foldername(name))[2] IN (
    SELECT id::text FROM public.turing_participants
    WHERE routed_human_user_id = auth.uid()
  )
);

---------------------------------------------------------------------
-- 8. Audio-mode pulse trigger
---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.turing_pulse_persona_audio()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_persona_id UUID;
  v_mode TEXT;
BEGIN
  IF NEW.sender_type <> 'responder' OR NEW.audio_path IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT persona_id, mode
    INTO v_persona_id, v_mode
    FROM public.turing_participants
    WHERE id = NEW.participant_id;

  IF v_mode = 'human' AND v_persona_id IS NOT NULL THEN
    UPDATE public.turing_personas
      SET audio_mode_until = now() + INTERVAL '45 seconds',
          updated_at = now()
      WHERE id = v_persona_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_turing_pulse_persona_audio
AFTER INSERT ON public.turing_messages
FOR EACH ROW
EXECUTE FUNCTION public.turing_pulse_persona_audio();

---------------------------------------------------------------------
-- 9. Realtime publication
---------------------------------------------------------------------
ALTER PUBLICATION supabase_realtime ADD TABLE public.turing_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.turing_participant_state;
ALTER PUBLICATION supabase_realtime ADD TABLE public.turing_personas;
ALTER PUBLICATION supabase_realtime ADD TABLE public.turing_events;

---------------------------------------------------------------------
-- 10. updated_at maintenance
---------------------------------------------------------------------
CREATE TRIGGER trg_turing_events_updated_at
BEFORE UPDATE ON public.turing_events
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_turing_personas_updated_at
BEFORE UPDATE ON public.turing_personas
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
