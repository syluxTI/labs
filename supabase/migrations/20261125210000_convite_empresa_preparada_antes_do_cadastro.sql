-- Empresa preparada para um convidado que ainda não tem conta.
--
-- 20261125200000 cria a empresa do convidado quando a CONTA já existe. Quando
-- a pessoa ainda não se cadastrou (não está em auth.users), não há usuário para
-- vincular — mas dá para deixar a empresa pronta (nome do cliente + contato
-- principal com o e-mail do convite, source 'convite', sem membros), e o CS já
-- liga o produto nela em "Sem produtos".
--
-- Faltava a outra ponta: quando essa pessoa se cadastra, nada a colocava na
-- empresa preparada (link_orphan_profile_to_company só age quando o CONTATO é
-- inserido depois do perfil), e garantir_empresa_do_convidado criaria uma
-- SEGUNDA empresa. Agora:
--
--   * vincular_empresa_do_convite(user) — põe o convidado sem empresa na
--     empresa preparada para o e-mail dele e replica o que o
--     grant_company_product faria se ele já fosse membro (role + matrícula da
--     Academia, role do Vanguard);
--   * garantir_empresa_do_convidado tenta vincular ANTES de criar;
--   * trigger AFTER INSERT em shared.profiles chama o vínculo — o cadastro cai
--     na empresa certa por qualquer caminho (/cadastro, onboarding, script),
--     mesmo sem o deploy do register-company. Só vincula, nunca cria: fluxos
--     que inserem o perfil e logo depois a pertença numa empresa real não podem
--     ganhar uma empresa a mais.
--
-- Mesmas assinaturas de antes (uuid): CREATE OR REPLACE funciona em qualquer
-- ordem de aplicação, sem sobrecarga ambígua.

CREATE OR REPLACE FUNCTION public.vincular_empresa_do_convite(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'academia', 'pg_temp'
AS $$
DECLARE
  v_email text;
  v_id    uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('garantir_empresa_do_convidado'), hashtext(p_user_id::text));

  IF EXISTS (SELECT 1 FROM shared.users_companies uc WHERE uc.user_id = p_user_id) THEN
    RETURN NULL;
  END IF;
  IF shared.is_staff_v2(p_user_id) THEN
    RETURN NULL;
  END IF;

  SELECT lower(btrim(p.email)) INTO v_email FROM shared.profiles p WHERE p.id = p_user_id;
  IF v_email IS NULL OR v_email = '' THEN
    RETURN NULL;
  END IF;

  -- Empresa preparada: nasceu de convite, ainda sem ninguém, e o contato
  -- principal é este e-mail.
  SELECT c.id INTO v_id
    FROM shared.companies c
    JOIN public.company_contacts cc
      ON cc.company_id = c.id AND cc.is_primary
   WHERE c.source = 'convite'
     AND lower(btrim(cc.email)) = v_email
     AND NOT EXISTS (SELECT 1 FROM shared.users_companies uc WHERE uc.company_id = c.id)
   ORDER BY c.created_at DESC
   LIMIT 1;

  IF v_id IS NULL THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.users_companies (company_id, user_id)
  VALUES (v_id, p_user_id)
  ON CONFLICT (company_id, user_id) DO NOTHING;

  -- O CS pode ter ligado produtos antes de a pessoa existir. O
  -- grant_company_product só cuida de quem JÁ era membro; replica aqui a parte
  -- por pessoa (sem role a pessoa fica fora do portal; a matrícula é a âncora
  -- do progresso na Academia).
  IF EXISTS (SELECT 1 FROM shared.company_entitlements ce
              WHERE ce.company_id = v_id AND ce.product = 'academia'
                AND ce.status IN ('active', 'trialing')) THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    SELECT p_user_id, 'academia', 'client'
     WHERE NOT EXISTS (SELECT 1 FROM shared.user_roles_v2 r
                        WHERE r.user_id = p_user_id AND r.product = 'academia')
    ON CONFLICT DO NOTHING;

    INSERT INTO academia.matriculas (user_id, company_id)
    VALUES (p_user_id, v_id)
    ON CONFLICT (company_id, user_id) DO UPDATE
      SET status = 'ativa', updated_at = now()
    WHERE academia.matriculas.status <> 'ativa';
  END IF;

  IF EXISTS (SELECT 1 FROM shared.company_entitlements ce
              WHERE ce.company_id = v_id AND ce.product = 'vanguard'
                AND ce.status IN ('active', 'trialing')) THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    SELECT p_user_id, 'vanguard', 'client'
     WHERE NOT EXISTS (SELECT 1 FROM shared.user_roles_v2 r
                        WHERE r.user_id = p_user_id AND r.product = 'vanguard')
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION public.vincular_empresa_do_convite(uuid) IS
  'Põe o usuário sem empresa na empresa preparada para o e-mail dele (source convite, sem membros, contato principal = e-mail) e replica os efeitos por pessoa dos produtos já liberados nela. Nunca cria empresa. Devolve o id da empresa ou NULL.';

REVOKE ALL ON FUNCTION public.vincular_empresa_do_convite(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vincular_empresa_do_convite(uuid) TO service_role;

-- Mesmo corpo de 20261125200000, com o vínculo à empresa preparada antes de
-- criar uma nova.
CREATE OR REPLACE FUNCTION public.garantir_empresa_do_convidado(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_email text;
  v_nome  text;
  v_phone text;
  v_id    uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('garantir_empresa_do_convidado'), hashtext(p_user_id::text));

  IF EXISTS (SELECT 1 FROM shared.users_companies uc WHERE uc.user_id = p_user_id) THEN
    RETURN NULL;
  END IF;
  IF shared.is_staff_v2(p_user_id) THEN
    RETURN NULL;
  END IF;

  -- Empresa já preparada para este e-mail: entra nela em vez de criar outra.
  v_id := public.vincular_empresa_do_convite(p_user_id);
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  SELECT lower(btrim(p.email)), NULLIF(btrim(p.full_name), ''), NULLIF(btrim(p.phone), '')
    INTO v_email, v_nome, v_phone
    FROM shared.profiles p
   WHERE p.id = p_user_id;

  IF v_email IS NULL OR v_email = '' THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(v_nome, NULLIF(btrim(ci.client_name), ''), split_part(v_email, '@', 1))
    INTO v_nome
    FROM public.client_invites ci
   WHERE lower(btrim(ci.client_email)) = v_email
   ORDER BY ci.sent_at DESC
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.companies (name, source, journey_status, is_active)
  VALUES (v_nome, 'convite', 'client_registered', false)
  RETURNING id INTO v_id;

  INSERT INTO shared.users_companies (company_id, user_id)
  VALUES (v_id, p_user_id)
  ON CONFLICT (company_id, user_id) DO NOTHING;

  INSERT INTO public.company_contacts (company_id, name, email, phone, is_primary, is_decision_maker)
  VALUES (v_id, v_nome, v_email, v_phone, true, true);

  RETURN v_id;
END;
$$;

-- Cadastro por qualquer caminho cai na empresa preparada. Roda dentro da
-- transação do signup (auth.users → handle_new_user → profiles): um erro aqui
-- derrubaria o cadastro, então vira WARNING e o cadastro segue.
CREATE OR REPLACE FUNCTION shared.tg_profile_entra_na_empresa_do_convite()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  BEGIN
    PERFORM public.vincular_empresa_do_convite(NEW.id);
  EXCEPTION WHEN others THEN
    RAISE WARNING 'vincular_empresa_do_convite(%) falhou: %', NEW.id, SQLERRM;
  END;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS profile_entra_na_empresa_do_convite ON shared.profiles;
CREATE TRIGGER profile_entra_na_empresa_do_convite
  AFTER INSERT ON shared.profiles
  FOR EACH ROW EXECUTE FUNCTION shared.tg_profile_entra_na_empresa_do_convite();

NOTIFY pgrst, 'reload schema';
