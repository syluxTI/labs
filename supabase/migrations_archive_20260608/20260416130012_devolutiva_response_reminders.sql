-- Devolutiva response deadline reminders for the CS team.
--
-- Clients have 30 days after a devolutiva is published (companies.devolutiva_completed_at)
-- to respond. A daily pg_cron job inserts deduplicated rows into company_tasks so the
-- assigned CS user sees the reminder in the existing /consultor/tarefas screen
-- when 15 and 7 days remain.

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.create_devolutiva_response_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  inserted_count integer := 0;
BEGIN
  WITH eligible AS (
    SELECT
      c.id AS company_id,
      c.name AS company_name,
      c.devolutiva_completed_at,
      CASE
        WHEN c.devolutiva_completed_at::date = CURRENT_DATE - 15 THEN '15_days'
        WHEN c.devolutiva_completed_at::date = CURRENT_DATE - 23 THEN '7_days'
      END AS reminder_type
    FROM public.companies c
    WHERE c.devolutiva_completed_at IS NOT NULL
      AND c.journey_status IN ('devolutiva_completed', 'devolutiva_pending_approval')
      AND c.devolutiva_completed_at::date IN (CURRENT_DATE - 15, CURRENT_DATE - 23)
  ),
  with_cs AS (
    SELECT
      e.*,
      (
        SELECT m.user_id
        FROM public.company_team_members m
        WHERE m.company_id = e.company_id
          AND m.role = 'cs'
        ORDER BY m.is_primary DESC NULLS LAST, m.assigned_at DESC
        LIMIT 1
      ) AS cs_user_id
    FROM eligible e
  ),
  payload AS (
    SELECT
      w.company_id,
      w.cs_user_id,
      CASE w.reminder_type
        WHEN '15_days' THEN 'Cliente: 15 dias para responder devolutiva'
        WHEN '7_days'  THEN 'Cliente: 7 dias para responder devolutiva'
      END AS task_title,
      CASE w.reminder_type
        WHEN '15_days' THEN 'medium'
        WHEN '7_days'  THEN 'high'
      END AS task_priority,
      'Cliente ' || w.company_name
        || ' ainda nao respondeu a devolutiva publicada em '
        || to_char(w.devolutiva_completed_at, 'DD/MM/YYYY')
        || '. Prazo final para resposta: '
        || to_char((w.devolutiva_completed_at + INTERVAL '30 days')::date, 'DD/MM/YYYY')
        || '. Entre em contato com o cliente para garantir o cumprimento do prazo.'
        AS task_description,
      (w.devolutiva_completed_at + INTERVAL '30 days')::date AS task_due_date
    FROM with_cs w
    WHERE w.cs_user_id IS NOT NULL
  )
  INSERT INTO public.company_tasks (
    company_id, title, description, status, priority, due_date,
    assigned_to, created_by
  )
  SELECT
    p.company_id, p.task_title, p.task_description, 'pending', p.task_priority,
    p.task_due_date, p.cs_user_id, p.cs_user_id
  FROM payload p
  WHERE NOT EXISTS (
    SELECT 1 FROM public.company_tasks t
    WHERE t.company_id = p.company_id
      AND t.title = p.task_title
  );

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$func$;

REVOKE ALL ON FUNCTION public.create_devolutiva_response_reminders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_devolutiva_response_reminders() TO service_role;

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'devolutiva-response-reminders') THEN
    PERFORM cron.schedule(
      'devolutiva-response-reminders',
      '0 8 * * *',
      'SELECT public.create_devolutiva_response_reminders();'
    );
  END IF;
END;
$do$;
