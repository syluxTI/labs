-- BRL-223 Fase 2b — sync maestro.businesses → shared.companies.
--
-- Com a página /maestro/editar-dados removida (13/07), o CRUD de empresa do
-- usuário pago acontece em /maestro/meus-negocios, que escreve
-- maestro.businesses. shared.companies é a fonte canônica da plataforma
-- (switcher, contexto de IA) — este trigger mantém as duas em dia:
--   * INSERT/UPDATE de business sem company_id → cria a empresa canônica
--     (ou reaproveita uma empresa do próprio usuário com o mesmo nome) e
--     vincula: profiles.company_id se o usuário ainda não tem primária,
--     senão linha de sócio em shared.company_products.
--   * UPDATE de business já vinculada → espelha os campos na companies.
--   * maestro_expectations NÃO é espelhada (vive na atividade
--     'onboarding-maestro', em activity_submissions — decisão 13/07).

-- Conversão de faixa de faturamento (businesses guarda o rótulo TEXT;
-- companies guarda o ponto médio NUMERIC). Versão permanente do helper usado
-- na migração de dados 20260713151000.
CREATE OR REPLACE FUNCTION "shared"."revenue_bracket_to_numeric"(v text) RETURNS numeric
    LANGUAGE sql IMMUTABLE
    AS $$
  SELECT CASE btrim(v)
    WHEN 'Até R$ 10 mil'              THEN 5000
    WHEN 'R$ 10 mil – R$ 30 mil'      THEN 20000
    WHEN 'R$ 30 mil – R$ 50 mil'      THEN 40000
    WHEN 'R$ 50 mil – R$ 100 mil'     THEN 75000
    WHEN 'R$ 100 mil – R$ 250 mil'    THEN 175000
    WHEN 'R$ 250 mil – R$ 500 mil'    THEN 375000
    WHEN 'R$ 500 mil – R$ 1 milhão'   THEN 750000
    WHEN 'R$ 1 milhão – R$ 5 milhões' THEN 3000000
    WHEN 'Acima de R$ 5 milhões'      THEN 5000000
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION "maestro"."sync_business_to_company"() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
DECLARE
  v_owner_primary uuid;
  v_existing      uuid;
BEGIN
  IF NULLIF(btrim(NEW.name), '') IS NULL THEN
    RETURN NEW;  -- sem nome não há empresa canônica a criar/sincronizar
  END IF;

  IF NEW.company_id IS NULL THEN
    SELECT company_id INTO v_owner_primary
      FROM shared.profiles WHERE id = NEW.user_id;

    -- Reaproveita empresa do próprio usuário com o mesmo nome (evita
    -- duplicar a empresa criada pela migração de dados ou pelo enroll).
    SELECT c.id INTO v_existing
      FROM shared.companies c
     WHERE lower(btrim(c.name)) = lower(btrim(NEW.name))
       AND (c.id = v_owner_primary
            OR EXISTS (SELECT 1 FROM shared.company_products cp
                        WHERE cp.company_id = c.id AND cp.user_id = NEW.user_id))
     LIMIT 1;

    IF v_existing IS NOT NULL THEN
      NEW.company_id := v_existing;
    ELSE
      INSERT INTO shared.companies (
        name, segment, number_employees, years_in_business,
        current_monthly_revenue, projected_annual_revenue, has_partners,
        main_pain_points, website, instagram_handle, linkedin_handle,
        tiktok_handle, source, journey_status, is_active
      ) VALUES (
        btrim(NEW.name), NEW.segment, NEW.number_employees::text,
        NEW.years_in_business::numeric,
        shared.revenue_bracket_to_numeric(NEW.current_monthly_revenue),
        NEW.projected_annual_revenue, NEW.has_partners,
        NEW.main_pain_points, NEW.website, NEW.instagram_enterprise,
        NEW.linkedin_company, NEW.tiktok_enterprise,
        'maestro', 'client_registered', false
      ) RETURNING id INTO NEW.company_id;

      IF v_owner_primary IS NULL THEN
        -- Primeira empresa do usuário: vira a primária (NULL → valor passa
        -- no trigger de imutabilidade; triggers dw_* espelham a pertença).
        UPDATE shared.profiles SET company_id = NEW.company_id
         WHERE id = NEW.user_id;
      ELSE
        INSERT INTO shared.company_products (company_id, user_id, product)
        VALUES (NEW.company_id, NEW.user_id, 'maestro')
        ON CONFLICT (company_id, user_id, product) DO NOTHING;
      END IF;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.companies SET
      name                     = btrim(NEW.name),
      segment                  = NEW.segment,
      number_employees         = NEW.number_employees::text,
      years_in_business        = NEW.years_in_business::numeric,
      current_monthly_revenue  = shared.revenue_bracket_to_numeric(NEW.current_monthly_revenue),
      projected_annual_revenue = NEW.projected_annual_revenue,
      has_partners             = NEW.has_partners,
      main_pain_points         = NEW.main_pain_points,
      website                  = NEW.website,
      instagram_handle         = NEW.instagram_enterprise,
      linkedin_handle          = NEW.linkedin_company,
      tiktok_handle            = NEW.tiktok_enterprise
    WHERE id = NEW.company_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_sync_business_to_company" ON "maestro"."businesses";
CREATE TRIGGER "trg_sync_business_to_company"
  BEFORE INSERT OR UPDATE ON "maestro"."businesses"
  FOR EACH ROW EXECUTE FUNCTION "maestro"."sync_business_to_company"();

COMMENT ON FUNCTION "maestro"."sync_business_to_company" IS
  'Mantém shared.companies (fonte canônica) em dia com maestro.businesses após a remoção da página /maestro/editar-dados (BRL-223 Fase 2b).';
