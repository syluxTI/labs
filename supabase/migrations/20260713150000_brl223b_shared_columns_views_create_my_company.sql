-- BRL-223 Fase 2b (M1) — colunas novas em shared.profiles / shared.companies,
-- views public recriadas e RPC create_my_company.
--
-- Contexto: maestro.business_profiles será dividida (pessoa → shared.profiles,
-- empresa → shared.companies) e quarentenada. Estas colunas recebem os campos
-- que não tinham destino no shared.

-- ---------------------------------------------------------------------------
-- (1) Colunas de PESSOA em shared.profiles.
--     accepted_terms_at: registro legal do aceite de termos no enrollment
--     (maestro hoje; atlas/salus reutilizam na Fase 2c).
-- ---------------------------------------------------------------------------
ALTER TABLE "shared"."profiles"
  ADD COLUMN IF NOT EXISTS "instagram_personal" text,
  ADD COLUMN IF NOT EXISTS "linkedin_personal"  text,
  ADD COLUMN IF NOT EXISTS "tiktok_personal"    text,
  ADD COLUMN IF NOT EXISTS "accepted_terms_at"  timestamptz;

-- ---------------------------------------------------------------------------
-- (2) Colunas de EMPRESA em shared.companies.
--     linkedin_handle/tiktok_handle seguem o naming de instagram_handle
--     (destinos de linkedin_company/tiktok_enterprise).
--     maestro_expectations NÃO vira coluna (decisão 13/07): expectativa é
--     resposta da atividade de onboarding do Maestro ('onboarding-maestro'),
--     armazenada em maestro.activity_submissions.
-- ---------------------------------------------------------------------------
ALTER TABLE "shared"."companies"
  ADD COLUMN IF NOT EXISTS "linkedin_handle"      text,
  ADD COLUMN IF NOT EXISTS "tiktok_handle"        text;

COMMENT ON COLUMN "shared"."companies"."services_description" IS
  'Descrição do que a empresa vende/faz. Também recebe o main_product do cadastro Maestro (BRL-223 Fase 2b).';

-- ---------------------------------------------------------------------------
-- (3) Views recriadas. CREATE OR REPLACE VIEW exige as mesmas colunas nas
--     mesmas posições — novas colunas SEMPRE apendadas ao final.
--     public.profiles também ganha last_client_seen_at, coluna criada em
--     20260622180000 que nunca entrou na view (bug latente corrigido aqui).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW "public"."profiles" WITH ("security_invoker"='true') AS
 SELECT "id",
    "email",
    "full_name",
    "avatar_url",
    "phone",
    "company_id",
    "is_active",
    "created_at",
    "updated_at",
    "bio",
    "specialties",
    "google_calendar_id",
    "google_refresh_token",
    "google_calendar_connected",
    "is_active_core",
    "last_client_seen_at",
    "instagram_personal",
    "linkedin_personal",
    "tiktok_personal",
    "accepted_terms_at"
   FROM "shared"."profiles";

CREATE OR REPLACE VIEW "public"."companies" WITH ("security_invoker"='true') AS
 SELECT "id",
    "name",
    "trading_name",
    "cnpj",
    "segment",
    "number_employees",
    "website",
    "logo_url",
    "journey_status",
    "source",
    "notes",
    "is_active",
    "created_at",
    "updated_at",
    "health_score",
    "onboarding_completed_at",
    "diagnostic_completed_at",
    "devolutiva_completed_at",
    "chat_recipient_user_id",
    "instagram_handle",
    "years_in_business",
    "business_units",
    "has_partners",
    "services_description",
    "current_monthly_revenue",
    "projected_annual_revenue",
    "main_pain_points",
    "vanguard_expectations",
    "average_ticket",
    "linkedin_handle",
    "tiktok_handle"
   FROM "shared"."companies";

-- ---------------------------------------------------------------------------
-- (4) RPC create_my_company — INSERT em shared.companies é staff-only por RLS;
--     este é o caminho self-service do botão "Adicionar empresa" em /conta.
--     Semântica (13/07):
--       * usuário SEM empresa primária → a nova vira profiles.company_id
--         (NULL → valor passa no trigger de imutabilidade; os triggers dw_*
--         materializam a pertença em shared.company_products);
--       * usuário COM primária → empresa ADICIONAL: linhas diretas em
--         shared.company_products, uma por produto ativo do usuário (é a
--         pertença que faz a empresa aparecer no switcher de /produtos).
--     Empresa nasce fora do pipeline CS: journey_status='client_registered',
--     is_active=false (o kanban CS filtra is_active=true).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."create_my_company"(
  "p_name" text,
  "p_segment" text DEFAULT NULL,
  "p_services_description" text DEFAULT NULL,
  "p_website" text DEFAULT NULL
) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_id      uuid;
  v_primary uuid;
  v_links   integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF COALESCE(btrim(p_name), '') = '' THEN
    RAISE EXCEPTION 'nome da empresa é obrigatório';
  END IF;

  SELECT company_id INTO v_primary FROM shared.profiles WHERE id = auth.uid();

  -- Nome repetido entre as empresas do próprio usuário = duplicata acidental.
  IF EXISTS (
    SELECT 1 FROM shared.companies c
    WHERE lower(btrim(c.name)) = lower(btrim(p_name))
      AND (c.id = v_primary
           OR EXISTS (SELECT 1 FROM shared.company_products cp
                       WHERE cp.company_id = c.id AND cp.user_id = auth.uid()))
  ) THEN
    RAISE EXCEPTION 'você já está vinculado a uma empresa com esse nome'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO shared.companies (name, segment, services_description, website,
                                source, journey_status, is_active)
  VALUES (btrim(p_name), p_segment, p_services_description, p_website,
          'conta', 'client_registered', false)
  RETURNING id INTO v_id;

  IF v_primary IS NULL THEN
    UPDATE shared.profiles SET company_id = v_id WHERE id = auth.uid();
  ELSE
    INSERT INTO shared.company_products (company_id, user_id, product)
    SELECT v_id, auth.uid(), pa.product
      FROM shared.product_access pa
     WHERE pa.user_id = auth.uid() AND pa.revoked_at IS NULL
    ON CONFLICT (company_id, user_id, product) DO NOTHING;

    GET DIAGNOSTICS v_links = ROW_COUNT;
    IF v_links = 0 THEN
      -- Sem produto ativo não há linha de pertença possível (product é NOT
      -- NULL) e a empresa ficaria invisível — aborta com mensagem clara.
      RAISE EXCEPTION 'você precisa de ao menos um produto ativo para vincular uma nova empresa'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION "public"."create_my_company" IS
  'Botão "Adicionar empresa" de /conta: cria a empresa (fora do pipeline CS) e associa o usuário — primária via profiles.company_id quando não há uma, senão pertença em shared.company_products (BRL-223 Fase 2b).';

GRANT EXECUTE ON FUNCTION "public"."create_my_company" TO "authenticated";
