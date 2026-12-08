-- Ajuste do grid de horários da tarde no CORE.
--
-- O negócio deixou de oferecer o slot 14:00–15:00 e passou a oferecer
-- 14:30–15:30. Como há buffer de 30 min entre reuniões, toda a tarde desloca
-- +30 min, mantendo 5 slots/dia:
--   antes: 09:30–10:30 · 11:00–12:00 · 14:00–15:00 · 15:30–16:30 · 17:00–18:00
--   agora: 09:30–10:30 · 11:00–12:00 · 14:30–15:30 · 16:00–17:00 · 17:30–18:30
--
-- Só afeta disponibilidade NOVA — reuniões já gravadas em core.meetings
-- mantêm seus horários. `compute_cs_pool_availability` herda o novo grid
-- automaticamente (só refana esta função). CREATE OR REPLACE preserva owner
-- e grants. Único delta vs. o baseline é o bloco VALUES da tarde.

CREATE OR REPLACE FUNCTION "core"."compute_host_availability"("host_uuid" "uuid", "from_date" "date", "until_date" "date") RETURNS TABLE("available_date" "date", "start_time" time without time zone, "end_time" time without time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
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
        ('09:30'::time, '10:30'::time),
        ('11:00'::time, '12:00'::time),
        ('14:30'::time, '15:30'::time),
        ('16:00'::time, '17:00'::time),
        ('17:30'::time, '18:30'::time)
      ) AS s(st, et)
    LOOP
      -- Reuniões reais (Vanguard) — com buffer 30min antes/depois
      IF EXISTS (
        SELECT 1 FROM public.consulting_sessions s
        WHERE s.consultant_id = host_uuid
          AND s.session_date = d
          AND s.status IN ('scheduled', 'confirmed')
          AND NOT (
            slot.st >= s.end_time + INTERVAL '30 minutes'
            OR slot.et + INTERVAL '30 minutes' <= s.start_time
          )
      ) THEN
        CONTINUE;
      END IF;

      -- Reuniões reais (CORE) — com buffer 30min antes/depois
      IF EXISTS (
        SELECT 1 FROM core.meetings m
        WHERE m.consultant_user_id = host_uuid
          AND m.session_date = d
          AND m.status IN ('scheduled', 'confirmed')
          AND NOT (
            slot.st >= m.end_time + INTERVAL '30 minutes'
            OR slot.et + INTERVAL '30 minutes' <= m.start_time
          )
      ) THEN
        CONTINUE;
      END IF;

      -- Bloqueios manuais do CORE (sem buffer — é controle do próprio CS)
      IF EXISTS (
        SELECT 1 FROM core.consultant_blocked_times b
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
