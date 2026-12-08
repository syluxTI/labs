-- Self-serve persona choice for the Turing event activity.
--
-- New flow (replaces auto-assign-everyone):
--   1. Admin's bulk "Atribuir todos os clientes" picks ONE lucky client and
--      creates only that row (routed to real Laine). No other rows.
--   2. Every other client sees two cards in the activity — Marcia or Laine —
--      and creates their own AI participant row by calling
--      turing_join_with_persona(event, persona).
--
-- Both RPCs are SECURITY DEFINER so they bypass the staff-only RLS on
-- turing_participants and turing_events.

-- Returns: { event: {...}, personas: [...] } as JSON, or NULL.
-- Skips users who already have a participant row in any open/revealed
-- event — those users go straight to the chat instead of the picker.
CREATE OR REPLACE FUNCTION public.turing_joinable_event_for_me()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_event_id uuid;
  v_event_row record;
  v_personas jsonb;
BEGIN
  IF v_user IS NULL THEN RETURN NULL; END IF;

  -- Already a participant in an active event? Caller should render the chat
  -- via useTuringActiveEvent, not the picker.
  IF EXISTS (
    SELECT 1
      FROM public.turing_participants p
      JOIN public.turing_events e ON e.id = p.event_id
     WHERE p.client_user_id = v_user
       AND e.status IN ('open', 'revealed')
  ) THEN
    RETURN NULL;
  END IF;

  -- Most recent open event. Only 'open' is joinable mid-event; 'closed' and
  -- 'revealed' are end-of-event states where late joins make no sense.
  SELECT id INTO v_event_id
    FROM public.turing_events
   WHERE status = 'open'
   ORDER BY created_at DESC
   LIMIT 1;
  IF v_event_id IS NULL THEN RETURN NULL; END IF;

  SELECT * INTO v_event_row FROM public.turing_events WHERE id = v_event_id;

  SELECT jsonb_agg(
           jsonb_build_object(
             'id', id,
             'display_name', display_name,
             'avatar_url', avatar_url,
             'has_human', human_user_id IS NOT NULL
           )
           ORDER BY display_name
         )
    INTO v_personas
    FROM public.turing_personas
   WHERE event_id = v_event_id;

  RETURN jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_event_row.id,
      'name', v_event_row.name,
      'status', v_event_row.status
    ),
    'personas', COALESCE(v_personas, '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.turing_joinable_event_for_me() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.turing_joinable_event_for_me() TO authenticated;

-- Creates the caller's participant row for the chosen persona. Always
-- mode='ai' — the only path to mode='human' is the admin lucky-pick flow.
-- Idempotent: returns the existing row if the user already joined.
CREATE OR REPLACE FUNCTION public.turing_join_with_persona(
  p_event_id uuid,
  p_persona_id uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_existing uuid;
  v_event_status text;
  v_persona_event uuid;
  v_new_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Não autenticado' USING ERRCODE = '42501';
  END IF;

  -- Already joined? Return that participant row id.
  SELECT id INTO v_existing
    FROM public.turing_participants
   WHERE event_id = p_event_id AND client_user_id = v_user
   LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  -- Event must be open.
  SELECT status INTO v_event_status
    FROM public.turing_events
   WHERE id = p_event_id;
  IF v_event_status IS NULL THEN
    RAISE EXCEPTION 'Evento não encontrado' USING ERRCODE = '22023';
  END IF;
  IF v_event_status <> 'open' THEN
    RAISE EXCEPTION 'Evento não está aberto para entrada' USING ERRCODE = '22023';
  END IF;

  -- Persona must belong to that event.
  SELECT event_id INTO v_persona_event
    FROM public.turing_personas
   WHERE id = p_persona_id;
  IF v_persona_event IS NULL OR v_persona_event <> p_event_id THEN
    RAISE EXCEPTION 'Persona inválida para este evento' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.turing_participants (
    event_id, client_user_id, persona_id,
    mode, routed_human_user_id, is_lucky
  ) VALUES (
    p_event_id, v_user, p_persona_id,
    'ai', NULL, false
  )
  RETURNING id INTO v_new_id;

  INSERT INTO public.turing_participant_state (participant_id, responder_typing)
  VALUES (v_new_id, false)
  ON CONFLICT (participant_id) DO NOTHING;

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.turing_join_with_persona(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.turing_join_with_persona(uuid, uuid) TO authenticated;
