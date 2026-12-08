-- Production-readiness fixes for the turing self-join flow:
--
--   1. The hardcoded "Admin Test ·" events are status='open' so admins can
--      test the chat. Without exclusion, turing_joinable_event_for_me()
--      would route real users to those test events. Skip them by name.
--
--   2. Helper function the lucky-pick edge function calls to atomically
--      designate the lucky client. Handles the race where the lucky person
--      already self-joined as AI before admin clicked "Atribuir": instead
--      of failing the unique constraint, UPDATE their existing row to
--      route to real Laine.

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

  IF EXISTS (
    SELECT 1
      FROM public.turing_participants p
      JOIN public.turing_events e ON e.id = p.event_id
     WHERE p.client_user_id = v_user
       AND e.status IN ('open', 'revealed')
  ) THEN
    RETURN NULL;
  END IF;

  -- Most recent open NON-TEST event. The "Admin Test ·" events are
  -- visible only to admins via TuringTestAdmin (which bypasses this RPC
  -- by hardcoded UUID).
  SELECT id INTO v_event_id
    FROM public.turing_events
   WHERE status = 'open'
     AND name NOT LIKE 'Admin Test ·%'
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

-- Atomically designate one lucky client. Idempotent: returns NULL if a
-- lucky already exists. Handles the race where lucky already self-joined
-- as AI by UPDATING their row in place.
CREATE OR REPLACE FUNCTION public.turing_designate_lucky(
  p_event_id uuid,
  p_client_user_ids uuid[]
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_lucky_already uuid;
  v_laine_persona record;
  v_lucky_id uuid;
  v_existing_participant uuid;
  v_new_participant_id uuid;
BEGIN
  -- Already claimed?
  SELECT client_user_id INTO v_lucky_already
    FROM public.turing_participants
   WHERE event_id = p_event_id AND is_lucky = true
   LIMIT 1;
  IF v_lucky_already IS NOT NULL THEN
    RETURN jsonb_build_object(
      'lucky_already_claimed', true,
      'lucky_client_user_id', v_lucky_already
    );
  END IF;

  -- Find the persona with the human_user_id (real Laine).
  SELECT id, human_user_id INTO v_laine_persona
    FROM public.turing_personas
   WHERE event_id = p_event_id
     AND human_user_id IS NOT NULL
   LIMIT 1;
  IF v_laine_persona.id IS NULL THEN
    RAISE EXCEPTION 'No human-routed persona configured for this event' USING ERRCODE = '22023';
  END IF;

  IF array_length(p_client_user_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('lucky_client_user_id', NULL, 'message', 'empty pool');
  END IF;

  -- Pick a random client from the input pool.
  v_lucky_id := p_client_user_ids[1 + floor(random() * array_length(p_client_user_ids, 1))::int];

  -- If they already have a row, promote it. Otherwise insert.
  SELECT id INTO v_existing_participant
    FROM public.turing_participants
   WHERE event_id = p_event_id AND client_user_id = v_lucky_id
   LIMIT 1;

  IF v_existing_participant IS NOT NULL THEN
    UPDATE public.turing_participants
       SET persona_id = v_laine_persona.id,
           mode = 'human',
           routed_human_user_id = v_laine_persona.human_user_id,
           is_lucky = true
     WHERE id = v_existing_participant;
    v_new_participant_id := v_existing_participant;
  ELSE
    INSERT INTO public.turing_participants (
      event_id, client_user_id, persona_id,
      mode, routed_human_user_id, is_lucky
    ) VALUES (
      p_event_id, v_lucky_id, v_laine_persona.id,
      'human', v_laine_persona.human_user_id, true
    )
    RETURNING id INTO v_new_participant_id;

    INSERT INTO public.turing_participant_state (participant_id, responder_typing)
    VALUES (v_new_participant_id, false)
    ON CONFLICT (participant_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'lucky_client_user_id', v_lucky_id,
    'participant_id', v_new_participant_id,
    'promoted_existing', v_existing_participant IS NOT NULL
  );
END;
$$;

REVOKE ALL ON FUNCTION public.turing_designate_lucky(uuid, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.turing_designate_lucky(uuid, uuid[]) TO service_role;
