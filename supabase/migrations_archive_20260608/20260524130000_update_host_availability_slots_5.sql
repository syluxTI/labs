-- Atualiza `core.compute_host_availability` pra:
--
-- 1. Usar os 5 slots novos (09:30-10:30, 11:00-12:00, 14:00-15:00,
--    15:30-16:30, 17:00-18:00) — substitui os 4 antigos.
--    Slots espelhados em src/hooks/useAggregatedAvailability.tsx (Vanguard).
--
-- 2. Aplicar **buffer de 30min** entre reuniões consecutivas do mesmo host.
--    Um slot fica bloqueado se cai dentro de 30min antes do início OU 30min
--    depois do fim de qualquer reunião existente (Vanguard ou CORE). Na
--    prática a lista de slots já tem 30min de gap entre adjacentes, então o
--    buffer só atua em cenários off-slot (ex: Vanguard manual das 10:00-11:00
--    encostando no slot CORE 11:00-12:00).
--
-- Cap de 3 reuniões/dia (UNION consulting_sessions + core.meetings) e
-- conflito com `core.consultant_blocked_times` permanecem inalterados.
-- Bloqueio manual não tem buffer — o consultor já controla as bordas dele.
--
-- Esses slots cobrem entrevista_dono e entrevista_lider da fase Imersão.
-- A reunião quinzenal (Execução Guiada) terá schedule próprio quando
-- implementada — não usa esses slots.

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
        ('09:30'::time, '10:30'::time),
        ('11:00'::time, '12:00'::time),
        ('14:00'::time, '15:00'::time),
        ('15:30'::time, '16:30'::time),
        ('17:00'::time, '18:00'::time)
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
$function$;

COMMENT ON FUNCTION core.compute_host_availability(uuid, date, date) IS
  'Calcula slots disponíveis do host_uuid no range pra fase Imersão (entrevista_dono, entrevista_lider). 5 slots fixos: 09:30-10:30, 11:00-12:00, 14:00-15:00, 15:30-16:30, 17:00-18:00. Cap 3 reuniões/dia + buffer 30min entre reuniões (Vanguard ou CORE). Reunião quinzenal da Execução Guiada usa schedule próprio, não esse.';
