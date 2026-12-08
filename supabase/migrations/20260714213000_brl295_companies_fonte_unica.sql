-- BRL-295 — shared.companies vira a FONTE ÚNICA de informações de empresa.
--
-- maestro.businesses (negócios de usuários pagos) duplicava quase tudo de
-- shared.companies e já estava 100% vinculada (company_id preenchido em toda
-- linha, garantido por 20260713151000 + trigger de sync 20260713155000).
-- Aqui completamos o corte:
--   1. backfill NÃO-destrutivo de businesses → shared.companies (coalesce —
--      /conta pode ter dados mais novos que businesses). maestro_expectations
--      e main_pain_points ficam FORA: resposta dada dentro de um produto é
--      dado do produto (atividade 'onboarding-maestro'), não do schema shared
--      — o que existir em businesses é preservado em
--      maestro.activity_submissions (seção 1b).
--   2. maestro.products passa a referenciar company_id (business_id cai).
--   3. maestro.activity_submissions ganha company_id (backfill via mapping);
--      business_id fica órfão até o expurgo da quarentena (edge functions
--      antigas ainda enviam _business_id na janela de deploy).
--   4. Triggers de products resolvem o dono/assinante via empresa.
--   5. maestro.businesses congelada em quarantine (padrão 20260713154000).
--   6. Sócios (user_in_company) podem editar o perfil da empresa — no Maestro
--      a edição de empresa passa a escrever em shared.companies (BRL-301 já
--      igualou permissões de sócio para produtos).
--
-- ⚠️ ORDEM DE DEPLOY: as edge functions reapontadas (_shared/activity-
-- submission.ts → _company_id) deployam no mesmo merge; a janela em que a
-- versão antiga grava business_id é de segundos e a coluna órfã absorve.

-- ── 1) shared.companies ─────────────────────────────────────────────────────
UPDATE shared.companies c SET
  segment                  = COALESCE(c.segment, b.segment),
  number_employees         = COALESCE(c.number_employees, b.number_employees::text),
  years_in_business        = COALESCE(c.years_in_business, b.years_in_business::numeric),
  current_monthly_revenue  = COALESCE(c.current_monthly_revenue,
                                      shared.revenue_bracket_to_numeric(b.current_monthly_revenue)),
  projected_annual_revenue = COALESCE(c.projected_annual_revenue, b.projected_annual_revenue),
  has_partners             = COALESCE(c.has_partners, b.has_partners),
  website                  = COALESCE(c.website, b.website),
  instagram_handle         = COALESCE(c.instagram_handle, b.instagram_enterprise),
  linkedin_handle          = COALESCE(c.linkedin_handle, b.linkedin_company),
  tiktok_handle            = COALESCE(c.tiktok_handle, b.tiktok_enterprise)
FROM maestro.businesses b
WHERE b.company_id = c.id;

-- ── 1b) expectativa e dores → atividade de onboarding ───────────────────────
-- Expectativa e dores são respostas da atividade 'onboarding-maestro'
-- (decisão 13/07, 20260713151000 seção 5b) — não são colunas de empresa.
-- Antes da quarentena, o que só existe em businesses é preservado como
-- submissão:
--   * usuário SEM submissão de onboarding → submissão sintética (day/bloco 0);
--   * usuário cuja submissão mais recente está sem alguma das chaves (seed
--     antigo de business_profiles incompleto) → merge das chaves faltantes no
--     input (submissões reais do OnboardingPage têm as duas — intocadas).
-- Fonte por usuário: business primária; empate, a editada mais recentemente.
CREATE TEMP TABLE _brl295_latest_business ON COMMIT DROP AS
SELECT DISTINCT ON (b.user_id)
       b.user_id,
       NULLIF(btrim(b.maestro_expectations), '') AS expectations,
       NULLIF(btrim(b.main_pain_points), '')     AS pains
  FROM maestro.businesses b
 WHERE NULLIF(btrim(b.maestro_expectations), '') IS NOT NULL
    OR NULLIF(btrim(b.main_pain_points), '') IS NOT NULL
 ORDER BY b.user_id, b.is_primary DESC, b.updated_at DESC;

INSERT INTO maestro.activity_submissions (user_id, activity_key, day, bloco_id, input, output)
SELECT
  lb.user_id,
  'onboarding-maestro',
  0,
  0,
  jsonb_strip_nulls(jsonb_build_object(
    'maestro_expectations', lb.expectations,
    'main_pain_points',     lb.pains
  )),
  '{}'::jsonb
FROM _brl295_latest_business lb
WHERE NOT EXISTS (
  SELECT 1 FROM maestro.activity_submissions s
  WHERE s.user_id = lb.user_id AND s.activity_key = 'onboarding-maestro'
);

WITH latest_submission AS (
  SELECT DISTINCT ON (s.user_id) s.id, s.user_id, s.input
    FROM maestro.activity_submissions s
   WHERE s.activity_key = 'onboarding-maestro'
   ORDER BY s.user_id, s.created_at DESC
)
UPDATE maestro.activity_submissions s
   SET input = COALESCE(s.input, '{}'::jsonb)
             || jsonb_strip_nulls(jsonb_build_object(
                  'maestro_expectations',
                    CASE WHEN NULLIF(btrim(ls.input->>'maestro_expectations'), '') IS NULL
                         THEN lb.expectations END,
                  'main_pain_points',
                    CASE WHEN NULLIF(btrim(ls.input->>'main_pain_points'), '') IS NULL
                         THEN lb.pains END
                ))
  FROM latest_submission ls
  JOIN _brl295_latest_business lb ON lb.user_id = ls.user_id
 WHERE s.id = ls.id
   AND ((NULLIF(btrim(ls.input->>'maestro_expectations'), '') IS NULL AND lb.expectations IS NOT NULL)
     OR (NULLIF(btrim(ls.input->>'main_pain_points'), '') IS NULL AND lb.pains IS NOT NULL));

-- Guarda: nenhuma business nomeada pode estar sem empresa canônica.
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM maestro.businesses
   WHERE NULLIF(btrim(name), '') IS NOT NULL AND company_id IS NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'BRL-295: % businesses sem company_id — rode 20260713151000/155000 antes', n;
  END IF;
END $$;

-- ── 2) maestro.products → company_id ────────────────────────────────────────
ALTER TABLE maestro.products ADD COLUMN IF NOT EXISTS company_id uuid;

UPDATE maestro.products p SET company_id = b.company_id
  FROM maestro.businesses b
 WHERE b.id = p.business_id AND p.company_id IS NULL;

DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM maestro.products WHERE company_id IS NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'BRL-295: % products sem company_id após backfill', n;
  END IF;
END $$;

ALTER TABLE maestro.products ALTER COLUMN company_id SET NOT NULL;
ALTER TABLE maestro.products DROP CONSTRAINT IF EXISTS products_company_id_fkey;
ALTER TABLE maestro.products
  ADD CONSTRAINT products_company_id_fkey
  FOREIGN KEY (company_id) REFERENCES shared.companies(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_products_company_id ON maestro.products(company_id);

-- (o DROP de business_id vem DEPOIS da seção 4: os triggers antigos ainda
-- referenciam a coluna e bloqueiam o drop até as funções serem redefinidas.)

-- ── 3) maestro.activity_submissions → company_id ────────────────────────────
ALTER TABLE maestro.activity_submissions ADD COLUMN IF NOT EXISTS company_id uuid;

UPDATE maestro.activity_submissions s SET company_id = b.company_id
  FROM maestro.businesses b
 WHERE b.id = s.business_id AND s.company_id IS NULL;

ALTER TABLE maestro.activity_submissions
  DROP CONSTRAINT IF EXISTS activity_submissions_business_id_fkey;
CREATE INDEX IF NOT EXISTS idx_activity_submissions_company_id
  ON maestro.activity_submissions(company_id);
COMMENT ON COLUMN maestro.activity_submissions.business_id IS
  'ÓRFÃ (BRL-295): substituída por company_id em 14/07/2026. Absorve escritas de edge functions antigas na janela de deploy. Expurgo junto com quarantine._maestro_businesses_brl295_20260714.';

-- ── 4) Dono/assinante resolvido pela EMPRESA ────────────────────────────────
-- products.user_id tem FK para maestro.paid_subscriptions(user_id): o "dono"
-- de um produto é o ASSINANTE do workspace da empresa. Resolução: perfil cuja
-- empresa primária é a company e que assina; senão qualquer membro
-- (company_products) que assina; senão NULL (o trigger de limite barra).
CREATE OR REPLACE FUNCTION maestro.company_subscriber_id(_company uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'maestro', 'shared', 'public', 'pg_temp'
AS $$
  SELECT ps.user_id
    FROM maestro.paid_subscriptions ps
   WHERE ps.user_id IN (
           SELECT p.id FROM shared.profiles p WHERE p.company_id = _company
           UNION
           SELECT cp.user_id FROM shared.company_products cp WHERE cp.company_id = _company
         )
   ORDER BY (ps.user_id IN (SELECT p.id FROM shared.profiles p WHERE p.company_id = _company)) DESC
   LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION maestro.tg_products_sync_user_id()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'maestro', 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_owner uuid;
BEGIN
  v_owner := maestro.company_subscriber_id(NEW.company_id);
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'Company % has no Maestro subscriber', NEW.company_id
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.user_id := v_owner;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION maestro.tg_enforce_product_limit()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'maestro', 'public', 'pg_temp'
AS $$
DECLARE
  v_plan_code TEXT;
  v_max       INT;
  v_count     INT;
  v_user_id   UUID;
BEGIN
  -- O assinante da EMPRESA tem precedência (BRL-301): user_id chega com
  -- DEFAULT auth.uid() em INSERT de sócio e este trigger roda antes do sync.
  v_user_id := COALESCE(
    maestro.company_subscriber_id(NEW.company_id),
    NEW.user_id,
    auth.uid()
  );
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Cannot determine user for product insert'
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.user_id := v_user_id;

  SELECT pl.code, pl.max_products
    INTO v_plan_code, v_max
    FROM maestro.subscriptions s
    JOIN maestro.plans pl ON pl.id = s.plan_id
   WHERE s.user_id = v_user_id
     AND s.status IN ('active', 'past_due')
   LIMIT 1;

  IF v_plan_code IS NULL THEN
    RAISE EXCEPTION 'User % has no live Maestro subscription', v_user_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM maestro.products WHERE user_id = v_user_id;
    IF v_count >= v_max THEN
      RAISE EXCEPTION 'Plano % permite no máximo % produtos (atual: %)',
        v_plan_code, v_max, v_count
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Primeiro produto DA EMPRESA vira primário (antes: do business).
CREATE OR REPLACE FUNCTION maestro.tg_set_first_product_primary()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.is_primary IS NOT TRUE
     AND NOT EXISTS (
       SELECT 1 FROM maestro.products
        WHERE company_id = NEW.company_id AND is_primary = true
     ) THEN
    NEW.is_primary := true;
  END IF;
  RETURN NEW;
END;
$$;

-- O trigger de sync era "BEFORE INSERT OR UPDATE OF business_id" — a cláusula
-- OF prende a dependência na coluna; recriado apontando para company_id.
DROP TRIGGER IF EXISTS trg_products_sync_user_id ON maestro.products;
CREATE TRIGGER trg_products_sync_user_id
  BEFORE INSERT OR UPDATE OF company_id ON maestro.products
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_products_sync_user_id();

-- Com as funções redefinidas (nada mais referencia a coluna), o corte:
ALTER TABLE maestro.products DROP COLUMN IF EXISTS business_id;

-- ── 5) Quarentena de maestro.businesses ─────────────────────────────────────
DROP TRIGGER IF EXISTS trg_sync_business_to_company    ON maestro.businesses;
DROP TRIGGER IF EXISTS trg_enforce_business_limit      ON maestro.businesses;
DROP TRIGGER IF EXISTS trg_set_first_business_primary  ON maestro.businesses;
DROP TRIGGER IF EXISTS trg_businesses_touch_updated_at ON maestro.businesses;
DROP FUNCTION IF EXISTS maestro.sync_business_to_company();
DROP FUNCTION IF EXISTS maestro.tg_enforce_business_limit();
DROP FUNCTION IF EXISTS maestro.tg_set_first_business_primary();

-- FKs derrubadas para congelar o snapshot (deleções futuras de assinaturas/
-- empresas não podem corroê-lo) — mesmo racional de 20260713154000.
ALTER TABLE IF EXISTS maestro.businesses
  DROP CONSTRAINT IF EXISTS businesses_user_id_fkey;
ALTER TABLE IF EXISTS maestro.businesses
  DROP CONSTRAINT IF EXISTS businesses_company_id_fkey;

ALTER TABLE IF EXISTS maestro.businesses
  RENAME TO "_maestro_businesses_brl295_20260714";
ALTER TABLE IF EXISTS maestro."_maestro_businesses_brl295_20260714"
  SET SCHEMA quarantine;

COMMENT ON TABLE quarantine."_maestro_businesses_brl295_20260714" IS
  'maestro.businesses congelada em 14/07/2026 (BRL-295). Fonte única de empresa: shared.companies; products/activity_submissions agora referenciam company_id (mapping preservado neste snapshot via id→company_id). Expurgo: ~30 dias sem erro em prod, junto com activity_submissions.business_id.';

-- ── 6) Sócios editam o perfil da empresa ────────────────────────────────────
-- Antes a edição de empresa do Maestro vivia em maestro.businesses (dono +
-- workspace via BRL-301). Com companies como fonte única, membros da empresa
-- (user_in_company: perfil primário ou company_products) ganham UPDATE.
DROP POLICY IF EXISTS "Members can update member companies" ON shared.companies;
CREATE POLICY "Members can update member companies" ON shared.companies
  FOR UPDATE TO authenticated
  USING (shared.user_in_company(auth.uid(), id))
  WITH CHECK (shared.user_in_company(auth.uid(), id));
