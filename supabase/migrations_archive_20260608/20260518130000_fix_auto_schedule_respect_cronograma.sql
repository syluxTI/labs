-- =========================================================================
-- Fix: the daily cron auto_schedule_kr_meetings + core.compute_host_availability
-- were checking only consulting_sessions overlap, ignoring every other source
-- of "busy" on a consultant's day:
--   - public.consultant_blocked_times      (manual blocks created by consultant/admin)
--   - public.cs_cronograma_events          (CS internal cronograma — team='consultant')
--   - public.cs_cronograma_event_attendees (attendee on someone else's cronograma)
--   - core.meetings                        (Core load on the same person)
--
-- On 2026-05-17 03:00 BRT the cron auto-booked 8 follow-ups for one CS who had
-- an explicit cs_cronograma_events "Bloqueio de horário" — one of the slots
-- (18/05 15:00-16:00) collided directly with that block. This migration
-- extends both code paths so the cron and the public CORE leader/owner
-- booking page share the same "busy" definition as useAggregatedAvailability
-- on the client.
-- =========================================================================

CREATE OR REPLACE FUNCTION public.auto_schedule_kr_meetings()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, core, pg_temp
AS $$
DECLARE
  rec RECORD;
  kr_num INT;
  okr_start TIMESTAMPTZ;
  days_elapsed INT;
  pending_start TIMESTAMPTZ;
  pending_days INT;
  v_consultant_id UUID;
  v_deadline_date DATE;
  v_session_date DATE;
  slot RECORD;
  day_session_count INT;
  core_day_count INT;
  conflict_count INT;
  core_conflict_count INT;
  block_count INT;
  cronograma_count INT;
  existing_count INT;
  triggered_count INT := 0;
  auto_booked_count INT := 0;
  found_slot BOOLEAN;
BEGIN
  -- Step A: Force-open scheduling for companies 45+ days into an OKR
  FOR rec IN
    SELECT c.id, c.journey_status::text AS status
    FROM companies c
    WHERE c.journey_status::text ~ '^action_plan_kr[1-5]_doing$'
  LOOP
    kr_num := (regexp_match(rec.status, 'kr(\d)'))[1]::int;
    SELECT cte.created_at INTO okr_start
    FROM company_timeline_events cte
    WHERE cte.company_id = rec.id AND cte.event_type = 'journey_status_change'
      AND cte.metadata->>'new_status' = rec.status
    ORDER BY cte.created_at DESC LIMIT 1;
    IF okr_start IS NULL THEN CONTINUE; END IF;
    days_elapsed := EXTRACT(DAY FROM (now() - okr_start))::int;
    IF days_elapsed >= 45 THEN
      UPDATE companies
      SET journey_status = ('meeting_kr' || kr_num || '_pending_schedule')::journey_status
      WHERE id = rec.id;
      triggered_count := triggered_count + 1;
    END IF;
  END LOOP;

  -- Step B: Auto-book KR meetings stuck at pending_schedule 7+ days
  FOR rec IN
    SELECT c.id, c.journey_status::text AS status
    FROM companies c
    WHERE c.journey_status::text ~ '^meeting_kr[1-5]_pending_schedule$'
  LOOP
    kr_num := (regexp_match(rec.status, 'kr(\d)'))[1]::int;
    SELECT cte.created_at INTO pending_start
    FROM company_timeline_events cte
    WHERE cte.company_id = rec.id AND cte.event_type = 'journey_status_change'
      AND cte.metadata->>'new_status' = rec.status
    ORDER BY cte.created_at DESC LIMIT 1;
    IF pending_start IS NULL THEN CONTINUE; END IF;
    pending_days := EXTRACT(DAY FROM (now() - pending_start))::int;
    IF pending_days < 7 THEN CONTINUE; END IF;

    SELECT COUNT(*) INTO existing_count FROM consulting_sessions cs
    WHERE cs.company_id = rec.id
      AND cs.session_type = 'followup'
      AND cs.kr_number = kr_num
      AND cs.status IN ('scheduled', 'confirmed');
    IF existing_count > 0 THEN CONTINUE; END IF;

    SELECT cs.consultant_id INTO v_consultant_id FROM consulting_sessions cs
    WHERE cs.company_id = rec.id
      AND cs.session_type = 'devolutiva'
      AND cs.status IN ('scheduled', 'confirmed', 'completed')
      AND cs.consultant_id IS NOT NULL
    ORDER BY cs.session_date DESC LIMIT 1;
    IF v_consultant_id IS NULL THEN CONTINUE; END IF;

    SELECT cte.created_at INTO okr_start FROM company_timeline_events cte
    WHERE cte.company_id = rec.id AND cte.event_type = 'journey_status_change'
      AND cte.metadata->>'new_status' = ('action_plan_kr' || kr_num || '_doing')
    ORDER BY cte.created_at DESC LIMIT 1;
    v_deadline_date := COALESCE(
      (okr_start + INTERVAL '2 months')::date,
      (now() + INTERVAL '14 days')::date
    );

    found_slot := false;
    FOR v_session_date IN
      SELECT d::date FROM generate_series((now() + INTERVAL '1 day')::date, v_deadline_date, '1 day'::interval) d
      WHERE EXTRACT(DOW FROM d) NOT IN (0, 6)
    LOOP
      SELECT COUNT(*) INTO day_session_count FROM consulting_sessions cs
      WHERE cs.consultant_id = v_consultant_id
        AND cs.session_date = v_session_date
        AND cs.status IN ('scheduled', 'confirmed');
      SELECT COUNT(*) INTO core_day_count FROM core.meetings m
      WHERE m.consultant_user_id = v_consultant_id
        AND m.session_date = v_session_date
        AND m.status IN ('scheduled', 'confirmed');
      IF (day_session_count + core_day_count) >= 3 THEN CONTINUE; END IF;

      FOR slot IN
        SELECT * FROM (VALUES
          ('09:00'::time,'10:00'::time),
          ('11:00'::time,'12:00'::time),
          ('15:00'::time,'16:00'::time),
          ('17:30'::time,'18:30'::time)
        ) AS s(start_t, end_t)
      LOOP
        SELECT COUNT(*) INTO conflict_count FROM consulting_sessions cs
        WHERE cs.consultant_id = v_consultant_id
          AND cs.session_date = v_session_date
          AND cs.status IN ('scheduled', 'confirmed')
          AND NOT (slot.start_t >= cs.end_time OR slot.end_t <= cs.start_time);
        IF conflict_count > 0 THEN CONTINUE; END IF;

        SELECT COUNT(*) INTO core_conflict_count FROM core.meetings m
        WHERE m.consultant_user_id = v_consultant_id
          AND m.session_date = v_session_date
          AND m.status IN ('scheduled', 'confirmed')
          AND NOT (slot.start_t >= m.end_time OR slot.end_t <= m.start_time);
        IF core_conflict_count > 0 THEN CONTINUE; END IF;

        SELECT COUNT(*) INTO block_count FROM consultant_blocked_times b
        WHERE b.consultant_id = v_consultant_id
          AND b.block_date = v_session_date
          AND NOT (slot.start_t >= b.end_time OR slot.end_t <= b.start_time);
        IF block_count > 0 THEN CONTINUE; END IF;

        SELECT COUNT(*) INTO cronograma_count FROM (
          SELECT e.start_time, e.end_time
          FROM cs_cronograma_events e
          WHERE e.team = 'consultant'
            AND e.owner_id = v_consultant_id
            AND e.event_date = v_session_date
            AND e.start_time IS NOT NULL AND e.end_time IS NOT NULL
          UNION ALL
          SELECT e.start_time, e.end_time
          FROM cs_cronograma_events e
          JOIN cs_cronograma_event_attendees a ON a.event_id = e.id
          WHERE e.team = 'consultant'
            AND a.consultant_id = v_consultant_id
            AND e.event_date = v_session_date
            AND e.start_time IS NOT NULL AND e.end_time IS NOT NULL
        ) x
        WHERE NOT (slot.start_t >= x.end_time OR slot.end_t <= x.start_time);
        IF cronograma_count > 0 THEN CONTINUE; END IF;

        INSERT INTO consulting_sessions (
          consultant_id, company_id, session_date, start_time, end_time,
          session_type, status, kr_number, auto_scheduled
        )
        VALUES (
          v_consultant_id, rec.id, v_session_date, slot.start_t, slot.end_t,
          'followup', 'scheduled', kr_num, true
        );
        UPDATE companies
        SET journey_status = ('meeting_kr' || kr_num || '_scheduled')::journey_status
        WHERE id = rec.id;
        auto_booked_count := auto_booked_count + 1;
        found_slot := true;
        EXIT;
      END LOOP;
      IF found_slot THEN EXIT; END IF;
    END LOOP;
  END LOOP;

  -- Step C: Auto-book final meeting (same hardening)
  FOR rec IN
    SELECT c.id FROM companies c WHERE c.journey_status = 'final_meeting_pending_schedule'
  LOOP
    SELECT cte.created_at INTO pending_start FROM company_timeline_events cte
    WHERE cte.company_id = rec.id AND cte.event_type = 'journey_status_change'
      AND cte.metadata->>'new_status' = 'final_meeting_pending_schedule'
    ORDER BY cte.created_at DESC LIMIT 1;
    IF pending_start IS NULL THEN CONTINUE; END IF;
    pending_days := EXTRACT(DAY FROM (now() - pending_start))::int;
    IF pending_days < 7 THEN CONTINUE; END IF;

    SELECT COUNT(*) INTO existing_count FROM consulting_sessions cs
    WHERE cs.company_id = rec.id
      AND cs.session_type = 'followup'
      AND cs.kr_number = 6
      AND cs.status IN ('scheduled', 'confirmed');
    IF existing_count > 0 THEN CONTINUE; END IF;

    SELECT cs.consultant_id INTO v_consultant_id FROM consulting_sessions cs
    WHERE cs.company_id = rec.id
      AND cs.session_type = 'devolutiva'
      AND cs.status IN ('scheduled', 'confirmed', 'completed')
      AND cs.consultant_id IS NOT NULL
    ORDER BY cs.session_date DESC LIMIT 1;
    IF v_consultant_id IS NULL THEN CONTINUE; END IF;

    v_deadline_date := COALESCE(
      (pending_start + INTERVAL '1 month')::date,
      (now() + INTERVAL '14 days')::date
    );

    found_slot := false;
    FOR v_session_date IN
      SELECT d::date FROM generate_series((now() + INTERVAL '1 day')::date, v_deadline_date, '1 day'::interval) d
      WHERE EXTRACT(DOW FROM d) NOT IN (0, 6)
    LOOP
      SELECT COUNT(*) INTO day_session_count FROM consulting_sessions cs
      WHERE cs.consultant_id = v_consultant_id
        AND cs.session_date = v_session_date
        AND cs.status IN ('scheduled', 'confirmed');
      SELECT COUNT(*) INTO core_day_count FROM core.meetings m
      WHERE m.consultant_user_id = v_consultant_id
        AND m.session_date = v_session_date
        AND m.status IN ('scheduled', 'confirmed');
      IF (day_session_count + core_day_count) >= 3 THEN CONTINUE; END IF;

      FOR slot IN
        SELECT * FROM (VALUES
          ('09:00'::time,'10:00'::time),
          ('11:00'::time,'12:00'::time),
          ('15:00'::time,'16:00'::time),
          ('17:30'::time,'18:30'::time)
        ) AS s(start_t, end_t)
      LOOP
        SELECT COUNT(*) INTO conflict_count FROM consulting_sessions cs
        WHERE cs.consultant_id = v_consultant_id
          AND cs.session_date = v_session_date
          AND cs.status IN ('scheduled', 'confirmed')
          AND NOT (slot.start_t >= cs.end_time OR slot.end_t <= cs.start_time);
        IF conflict_count > 0 THEN CONTINUE; END IF;

        SELECT COUNT(*) INTO core_conflict_count FROM core.meetings m
        WHERE m.consultant_user_id = v_consultant_id
          AND m.session_date = v_session_date
          AND m.status IN ('scheduled', 'confirmed')
          AND NOT (slot.start_t >= m.end_time OR slot.end_t <= m.start_time);
        IF core_conflict_count > 0 THEN CONTINUE; END IF;

        SELECT COUNT(*) INTO block_count FROM consultant_blocked_times b
        WHERE b.consultant_id = v_consultant_id
          AND b.block_date = v_session_date
          AND NOT (slot.start_t >= b.end_time OR slot.end_t <= b.start_time);
        IF block_count > 0 THEN CONTINUE; END IF;

        SELECT COUNT(*) INTO cronograma_count FROM (
          SELECT e.start_time, e.end_time
          FROM cs_cronograma_events e
          WHERE e.team = 'consultant'
            AND e.owner_id = v_consultant_id
            AND e.event_date = v_session_date
            AND e.start_time IS NOT NULL AND e.end_time IS NOT NULL
          UNION ALL
          SELECT e.start_time, e.end_time
          FROM cs_cronograma_events e
          JOIN cs_cronograma_event_attendees a ON a.event_id = e.id
          WHERE e.team = 'consultant'
            AND a.consultant_id = v_consultant_id
            AND e.event_date = v_session_date
            AND e.start_time IS NOT NULL AND e.end_time IS NOT NULL
        ) x
        WHERE NOT (slot.start_t >= x.end_time OR slot.end_t <= x.start_time);
        IF cronograma_count > 0 THEN CONTINUE; END IF;

        INSERT INTO consulting_sessions (
          consultant_id, company_id, session_date, start_time, end_time,
          session_type, status, kr_number, auto_scheduled
        )
        VALUES (
          v_consultant_id, rec.id, v_session_date, slot.start_t, slot.end_t,
          'followup', 'scheduled', 6, true
        );
        UPDATE companies
        SET journey_status = 'final_meeting_scheduled'::journey_status
        WHERE id = rec.id;
        auto_booked_count := auto_booked_count + 1;
        found_slot := true;
        EXIT;
      END LOOP;
      IF found_slot THEN EXIT; END IF;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'triggered', triggered_count,
    'auto_booked', auto_booked_count,
    'ran_at', now()
  );
END;
$$;

-- Same hardening for the Core leader/owner public booking calendar so the
-- public token + dono flow can't slot a leader on top of a cronograma block.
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

      IF EXISTS (
        SELECT 1 FROM public.cs_cronograma_events e
        WHERE e.team = 'consultant'
          AND e.owner_id = host_uuid
          AND e.event_date = d
          AND e.start_time IS NOT NULL AND e.end_time IS NOT NULL
          AND NOT (slot.st >= e.end_time OR slot.et <= e.start_time)
      ) THEN
        CONTINUE;
      END IF;

      IF EXISTS (
        SELECT 1
        FROM public.cs_cronograma_event_attendees a
        JOIN public.cs_cronograma_events e ON e.id = a.event_id
        WHERE e.team = 'consultant'
          AND a.consultant_id = host_uuid
          AND e.event_date = d
          AND e.start_time IS NOT NULL AND e.end_time IS NOT NULL
          AND NOT (slot.st >= e.end_time OR slot.et <= e.start_time)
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
