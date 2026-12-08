-- Split leads capture into dedicated schemas.
--
-- `leads` schema owns channel-agnostic lead identity.
-- `mini_quiz` schema owns everything specific to the Diagnóstico Rápido flow:
-- the extra profile fields captured by its form, per-session progress
-- tracking (so we can see where users drop off), and the final submission.

-- ============================================================
-- Schemas
-- ============================================================

CREATE SCHEMA IF NOT EXISTS leads;
CREATE SCHEMA IF NOT EXISTS mini_quiz;

GRANT USAGE ON SCHEMA leads TO authenticated, anon, service_role;
GRANT USAGE ON SCHEMA mini_quiz TO authenticated, anon, service_role;

-- ============================================================
-- leads.leads — generic capture
-- ============================================================

CREATE TABLE IF NOT EXISTS leads.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text,
  telefone text,
  cargo text,
  product_slug text NOT NULL,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  converted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email, product_slug)
);

-- Copy any existing rows from the legacy public.leads table.
-- Uses EXECUTE so the SELECT is parsed only when public.leads exists.
DO $$
DECLARE
  has_telefone boolean;
  select_telefone text;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'leads'
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'telefone'
    ) INTO has_telefone;
    select_telefone := CASE WHEN has_telefone THEN 'telefone' ELSE 'NULL::text' END;

    EXECUTE format($sql$
      INSERT INTO leads.leads (
        id, email, full_name, telefone, cargo, product_slug,
        utm_source, utm_medium, utm_campaign, utm_content,
        converted_at, created_at
      )
      SELECT
        id, email, full_name, %s, cargo, product_slug,
        utm_source, utm_medium, utm_campaign, utm_content,
        converted_at, created_at
      FROM public.leads
      ON CONFLICT (email, product_slug) DO NOTHING
    $sql$, select_telefone);
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON leads.leads TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON leads.leads TO anon;

ALTER TABLE leads.leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can read leads"
  ON leads.leads FOR SELECT
  USING (public.is_internal_staff(auth.uid()));

-- Writes go through edge functions using service_role; no anon/authenticated write policy.

-- ============================================================
-- mini_quiz.lead_profile — quiz-specific form answers
-- ============================================================

CREATE TABLE IF NOT EXISTS mini_quiz.lead_profile (
  lead_id uuid PRIMARY KEY REFERENCES leads.leads(id) ON DELETE CASCADE,
  empresa text,
  segmento text,
  cargo text,
  numero_funcionarios text,
  funcionarios text,
  cnpj text,
  ticket_medio text,
  faturamento_medio text,
  possui_crm text,
  utiliza_ia text,
  quantos_vendedores text,
  gestor_projetos text,
  area_governanca text,
  area_sucesso_cliente text,
  trafego_pago text,
  melhor_canal_aquisicao text,
  diferencial_empresa text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON mini_quiz.lead_profile TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON mini_quiz.lead_profile TO anon;

ALTER TABLE mini_quiz.lead_profile ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can read mini_quiz lead profiles"
  ON mini_quiz.lead_profile FOR SELECT
  USING (public.is_internal_staff(auth.uid()));

-- ============================================================
-- mini_quiz.progress — where a user stopped
-- ============================================================

CREATE TABLE IF NOT EXISTS mini_quiz.progress (
  lead_id uuid PRIMARY KEY REFERENCES leads.leads(id) ON DELETE CASCADE,
  phase text NOT NULL DEFAULT 'lead-form',
  pillar_index int NOT NULL DEFAULT 0,
  question_index int NOT NULL DEFAULT 0,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

GRANT SELECT, INSERT, UPDATE, DELETE ON mini_quiz.progress TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON mini_quiz.progress TO anon;

ALTER TABLE mini_quiz.progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can read mini_quiz progress"
  ON mini_quiz.progress FOR SELECT
  USING (public.is_internal_staff(auth.uid()));

-- ============================================================
-- mini_quiz.submissions — final quiz result (one per completion)
-- ============================================================

CREATE TABLE IF NOT EXISTS mini_quiz.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES leads.leads(id) ON DELETE SET NULL,
  respostas jsonb NOT NULL,
  scores jsonb NOT NULL,
  score_geral numeric(3,1) NOT NULL,
  estagio_geral text NOT NULL,
  gargalo_principal text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON mini_quiz.submissions TO authenticated, service_role;
GRANT SELECT, INSERT ON mini_quiz.submissions TO anon;

ALTER TABLE mini_quiz.submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can read mini_quiz submissions"
  ON mini_quiz.submissions FOR SELECT
  USING (public.is_internal_staff(auth.uid()));

-- ============================================================
-- Drop legacy public tables now that structure is in place.
-- Data was copied above where it existed.
-- ============================================================

DROP TABLE IF EXISTS public.mini_quiz_submissions CASCADE;
DROP TABLE IF EXISTS public.leads CASCADE;
