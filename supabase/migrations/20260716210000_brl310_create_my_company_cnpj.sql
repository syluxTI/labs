-- BRL-310 — create_my_company ganha p_cnpj (opcional).
--
-- O diálogo "Adicionar empresa" de /selecionar-empresa agora coleta CNPJ.
-- A checagem de duplicata precisa acontecer DENTRO da função (security
-- definer): o cliente não enxerga as companies dos outros por RLS, então não
-- há como pré-validar no front; e validar via UPDATE pós-criação deixaria uma
-- empresa órfã sem CNPJ quando a unique constraint estourasse.
--
-- Assinatura antiga tem de ser dropada (adicionar parâmetro com DEFAULT cria
-- um OVERLOAD, e chamadas antigas ficariam ambíguas). Todos os callers usam
-- parâmetros nomeados (AddCompanyDialog, NoCompanyDialog, useCreateBusiness
-- do Maestro) — seguem funcionando com o novo DEFAULT.

DROP FUNCTION IF EXISTS public.create_my_company(text, text, text, text);

CREATE OR REPLACE FUNCTION public.create_my_company(
  p_name text,
  p_segment text DEFAULT NULL,
  p_services_description text DEFAULT NULL,
  p_website text DEFAULT NULL,
  p_cnpj text DEFAULT NULL
) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_id      uuid;
  v_primary uuid;
  v_links   integer;
  v_cnpj    text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF COALESCE(btrim(p_name), '') = '' THEN
    RAISE EXCEPTION 'nome da empresa é obrigatório';
  END IF;

  -- CNPJ opcional: normaliza para 14 dígitos e barra duplicata ANTES do
  -- insert (a checagem precisa do security definer — RLS esconde as
  -- companies dos outros usuários).
  v_cnpj := NULLIF(regexp_replace(COALESCE(p_cnpj, ''), '\D', '', 'g'), '');
  IF v_cnpj IS NOT NULL THEN
    IF length(v_cnpj) <> 14 THEN
      RAISE EXCEPTION 'CNPJ inválido (14 dígitos)'
        USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM shared.companies c WHERE c.cnpj = v_cnpj) THEN
      RAISE EXCEPTION 'este CNPJ já possui cadastro na plataforma'
        USING ERRCODE = 'check_violation';
    END IF;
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

  INSERT INTO shared.companies (name, cnpj, segment, services_description, website,
                                source, journey_status, is_active)
  VALUES (btrim(p_name), v_cnpj, p_segment, p_services_description, p_website,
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

COMMENT ON FUNCTION public.create_my_company IS
  'Criação de empresa pelo próprio usuário (/selecionar-empresa, BRL-310; antes /conta): cria a empresa (fora do pipeline CS) e associa o usuário — primária via profiles.company_id quando não há uma, senão pertença em shared.company_products. p_cnpj opcional com checagem de duplicata.';

GRANT EXECUTE ON FUNCTION public.create_my_company(text, text, text, text, text)
  TO anon, authenticated, service_role;
