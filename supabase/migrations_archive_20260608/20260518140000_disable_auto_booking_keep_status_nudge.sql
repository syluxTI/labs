-- =========================================================================
-- Política: apenas os clientes podem marcar as reuniões. A função
-- auto_schedule_kr_meetings antes auto-bookava follow-ups quando a empresa
-- ficava 7+ dias em pending_schedule — isso gerou o incidente em que 8
-- sessões caíram na agenda de uma CS sem que os clientes tivessem agendado.
--
-- Esta migration remove Steps B e C (auto-booking de KR e da reunião final)
-- mas mantém Step A (transição automática action_plan_krN_doing →
-- meeting_krN_pending_schedule após 45 dias), porque é ela que coloca a
-- empresa no estado em que o portal mostra o agendamento ao cliente.
-- =========================================================================

CREATE OR REPLACE FUNCTION public.auto_schedule_kr_meetings()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  rec RECORD;
  kr_num INT;
  okr_start TIMESTAMPTZ;
  days_elapsed INT;
  triggered_count INT := 0;
BEGIN
  -- Step A: força empresas 45+ dias em action_plan_krN_doing para o estado
  -- pending_schedule, para que o cliente veja o card de "agendar reunião"
  -- no portal. Nenhuma sessão é criada aqui — quem marca é o cliente.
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

  RETURN jsonb_build_object(
    'triggered', triggered_count,
    'auto_booked', 0,
    'ran_at', now()
  );
END;
$$;

COMMENT ON FUNCTION public.auto_schedule_kr_meetings() IS
  'Apenas transiciona o journey_status para pending_schedule após 45 dias em action_plan_krN_doing. Não cria sessões — quem agenda é o cliente. (Auto-booking removido em 2026-05-18 após incidente.)';
