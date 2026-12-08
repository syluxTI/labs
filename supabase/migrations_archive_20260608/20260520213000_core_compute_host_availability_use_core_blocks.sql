-- Atualiza `core.compute_host_availability` pra ler de
-- `core.consultant_blocked_times` em vez de `public.consultant_blocked_times`
-- + `public.cs_cronograma_events` + `public.cs_cronograma_event_attendees`.
--
-- Motivo: bloqueios manuais agora são isolados por produto. Vanguard tem
-- suas tabelas (public), CORE tem a dele (core.consultant_blocked_times).
-- Bloqueios criados em Vanguard NÃO afetam mais a disponibilidade do CORE.
-- Reuniões REAIS (consulting_sessions + core.meetings) continuam contando
-- nos dois lados — se a pessoa está numa sessão Vanguard às 14h, ainda
-- bloqueia o slot de booking CORE no mesmo horário (caso real).

CREATE OR REPLACE FUNCTION core.compute_host_availability(host_uuid uuid, from_date date, until_date date)
 RETURNS TABLE(available_date date, start_time time without time zone, end_time time without time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'public', 'pg_temp'
AS $function$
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
      -- Reuniões reais (Vanguard)
      IF EXISTS (
        SELECT 1 FROM public.consulting_sessions s
        WHERE s.consultant_id = host_uuid
          AND s.session_date = d
          AND s.status IN ('scheduled', 'confirmed')
          AND NOT (slot.st >= s.end_time OR slot.et <= s.start_time)
      ) THEN
        CONTINUE;
      END IF;

      -- Reuniões reais (CORE)
      IF EXISTS (
        SELECT 1 FROM core.meetings m
        WHERE m.consultant_user_id = host_uuid
          AND m.session_date = d
          AND m.status IN ('scheduled', 'confirmed')
          AND NOT (slot.st >= m.end_time OR slot.et <= m.start_time)
      ) THEN
        CONTINUE;
      END IF;

      -- Bloqueios manuais do CORE (não lê mais public.consultant_blocked_times
      -- nem cs_cronograma_events — isolamento por produto)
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
$function$;

COMMENT ON FUNCTION core.compute_host_availability(uuid, date, date) IS
  'Calcula slots disponíveis do CS host_uuid no range. Considera busy: consulting_sessions, core.meetings e core.consultant_blocked_times. NÃO considera public.consultant_blocked_times nem cs_cronograma_events (esses são Vanguard-only desde 2026-05-20).';
