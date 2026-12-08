-- BRL-337: pool de entrevistas do dono só considera host com Google Calendar
-- conectado.
--
-- Sintoma: a Entrevista do Dono da Jussara Joana foi reagendada para
-- 21/07/2026 14:30 e sumiu da agenda da consultora. A row estava correta —
-- o que mudou foi o host: caiu na conta de teste "CS Core 1 (Dummy)".
--
-- Causa: `core-reschedule-meeting` redistribui o host de `entrevista_dono`
-- por carga (`pickLeastLoadedCSForSlot`), e os candidatos saem daqui. Esta
-- função só filtrava `cs_pool.active` + `is_active_core`, então contas sem
-- `staff_profiles` (logo, sem Google Calendar) passavam. Pior: sem GCal elas
-- nunca aparecem ocupadas no `fetchGCalBusyMap` e nunca acumulam carga —
-- são sempre "livres" com 0 reuniões, então VENCEM o desempate de
-- menos-carregado em qualquer slot. Um buraco negro de agendamento: a
-- reunião existe, o cliente recebe o convite, e nenhum consultor real é
-- convidado nem enxerga a reunião na própria agenda.
--
-- Fix: exigir `staff_profiles.google_calendar_connected = true`, o mesmo
-- critério que o seed do BRL-287 (20260715230000) já usava para montar a
-- pool — o runtime é que não o repetia. Quem não tem calendário conectado
-- não pode hospedar: não recebe o convite e não dá para checar conflito.
--
-- Efeito colateral desejado: um slot ofertado APENAS por host sem GCal
-- deixa de ser ofertado em `core-get-cs-availability`. Isso é correto —
-- era uma oferta que só podia terminar num host inválido.

CREATE OR REPLACE FUNCTION "core"."compute_cs_pool_availability"("from_date" "date", "until_date" "date")
RETURNS TABLE("available_date" "date", "start_time" time without time zone, "end_time" time without time zone, "host_uuid" "uuid")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
DECLARE
  cs_user RECORD;
BEGIN
  FOR cs_user IN
    SELECT cp.user_id
    FROM core.cs_pool cp
    JOIN public.profiles p ON p.id = cp.user_id
    JOIN public.staff_profiles sp ON sp.id = cp.user_id
    WHERE cp.active = true
      AND p.is_active_core = true
      AND sp.google_calendar_connected = true
  LOOP
    RETURN QUERY
      SELECT a.available_date, a.start_time, a.end_time, cs_user.user_id
      FROM core.compute_host_availability(cs_user.user_id, from_date, until_date) a;
  END LOOP;
END;
$$;

COMMENT ON FUNCTION "core"."compute_cs_pool_availability"("from_date" "date", "until_date" "date") IS 'Fans compute_host_availability across active CS in core.cs_pool que também estejam visíveis no CORE (profiles.is_active_core) e com Google Calendar conectado (staff_profiles.google_calendar_connected — BRL-337: sem GCal o host nunca parece ocupado e vence o desempate de menos-carregado, virando buraco negro de agendamento). Returns one row per (date, slot, CS user available) — caller deduplicates for display and picks one host_uuid at booking time.';

-- Saneamento: tira do pool quem não atende mais ao critério. Cobre as contas
-- dummy de teste (CS Core 1/2), que entraram na pool sem `staff_profiles` e
-- capturaram o reagendamento da Jussara Joana. Idempotente.
UPDATE core.cs_pool cp
SET active = false
WHERE cp.active = true
  AND NOT EXISTS (
    SELECT 1
    FROM public.staff_profiles sp
    WHERE sp.id = cp.user_id
      AND sp.google_calendar_connected = true
  );
