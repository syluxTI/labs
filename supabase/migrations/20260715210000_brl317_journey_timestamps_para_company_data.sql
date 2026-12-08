-- BRL-317 (Fase 1) — timestamps do funil Vanguard saem de shared.companies.
--
-- Mesma regra do BRL-295: dado do funil de um produto é dado DO PRODUTO.
-- onboarding_completed_at / diagnostic_completed_at / devolutiva_completed_at
-- marcam etapas exclusivas da jornada Vanguard e vão para
-- vanguard.company_data (1:1 com shared.companies, criada no BRL-295).
--
-- FICAM em shared.companies (fora do escopo desta fase):
--   * chat_recipient_user_id — per-empresa e cross-produto (o chat do Core/Hub
--     e o register-company também usam; ver useCoreChatRecipient.ts). Movê-lo
--     colocaria estado compartilhado em tabela de produto.
--   * journey_status — mistura ciclo de vida da plataforma com funil Vanguard;
--     exige split do enum (Fase 2 do BRL-317, decisão de design pendente).
--
-- Superfície reapontada no mesmo merge:
--   * banco: create_devolutiva_response_reminders (única função que lê os
--     campos) redefinida com JOIN em vanguard.company_data.
--   * front: useCompanyDetails (leitor único — Dashboard/AdminEmpresaDetalhe)
--     mescla os campos; escritores (useDiagnosticFlow, publicação de
--     relatórios em AdminCarteiraClientePanel/ClienteRelatorios/
--     CarteiraClientePanel) fazem upsert em vanguard.company_data.
--   * edge: seed-test-answers grava diagnostic_completed_at na tabela nova.

-- ── 1) Colunas novas em vanguard.company_data ───────────────────────────────
ALTER TABLE vanguard.company_data
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS diagnostic_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS devolutiva_completed_at timestamptz;

-- ── 2) Backfill (upsert: empresas com dores/expectativas já têm linha) ──────
INSERT INTO vanguard.company_data
  (company_id, onboarding_completed_at, diagnostic_completed_at, devolutiva_completed_at)
SELECT id, onboarding_completed_at, diagnostic_completed_at, devolutiva_completed_at
FROM shared.companies
WHERE onboarding_completed_at IS NOT NULL
   OR diagnostic_completed_at IS NOT NULL
   OR devolutiva_completed_at IS NOT NULL
ON CONFLICT (company_id) DO UPDATE SET
  onboarding_completed_at = EXCLUDED.onboarding_completed_at,
  diagnostic_completed_at = EXCLUDED.diagnostic_completed_at,
  devolutiva_completed_at = EXCLUDED.devolutiva_completed_at;

-- ── 3) create_devolutiva_response_reminders lê da tabela nova ───────────────
CREATE OR REPLACE FUNCTION public.create_devolutiva_response_reminders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vanguard'
AS $function$
DECLARE
  inserted_count integer := 0;
BEGIN
  WITH eligible AS (
    SELECT
      c.id AS company_id,
      c.name AS company_name,
      vcd.devolutiva_completed_at,
      CASE
        WHEN vcd.devolutiva_completed_at::date = CURRENT_DATE - 15 THEN '15_days'
        WHEN vcd.devolutiva_completed_at::date = CURRENT_DATE - 23 THEN '7_days'
      END AS reminder_type
    FROM public.companies c
    JOIN vanguard.company_data vcd ON vcd.company_id = c.id
    WHERE vcd.devolutiva_completed_at IS NOT NULL
      AND c.journey_status IN ('devolutiva_completed', 'devolutiva_pending_approval')
      AND vcd.devolutiva_completed_at::date IN (CURRENT_DATE - 15, CURRENT_DATE - 23)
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
$function$;

-- ── 4) View public.companies sem os campos + drop em shared.companies ───────
-- CREATE OR REPLACE não remove colunas de view — DROP + CREATE, reaplicando
-- security_invoker e grants (nenhuma view/função depende de public.companies;
-- funções resolvem em runtime via search_path).
DROP VIEW IF EXISTS public.companies;
CREATE VIEW public.companies
WITH (security_invoker = true) AS
SELECT
  id,
  name,
  trading_name,
  cnpj,
  segment,
  number_employees,
  website,
  logo_url,
  journey_status,
  source,
  notes,
  is_active,
  created_at,
  updated_at,
  health_score,
  chat_recipient_user_id,
  instagram_handle,
  years_in_business,
  business_units,
  has_partners,
  services_description,
  current_monthly_revenue,
  projected_annual_revenue,
  average_ticket,
  linkedin_handle,
  tiktok_handle
FROM shared.companies;

GRANT ALL ON public.companies TO anon, authenticated, service_role;

ALTER TABLE shared.companies DROP COLUMN IF EXISTS onboarding_completed_at;
ALTER TABLE shared.companies DROP COLUMN IF EXISTS diagnostic_completed_at;
ALTER TABLE shared.companies DROP COLUMN IF EXISTS devolutiva_completed_at;
