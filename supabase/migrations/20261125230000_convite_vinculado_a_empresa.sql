-- Convite do CS vinculado a uma empresa escolhida (ou criada) no envio.
--
-- Até aqui a empresa era deduzida DEPOIS: no cadastro, pelo e-mail do contato
-- principal ou criando uma com o nome da pessoa. Convite da Academia enviado
-- pelo Hub para quem não tinha empresa terminava com o cliente entrando com
-- todos os produtos de cadeado. Agora quem envia escolhe a empresa (ou cria
-- uma nova) e os produtos vão para ela já no envio (aplicar_convite); o
-- convidado entra nessa empresa ao se cadastrar (trigger em shared.profiles →
-- vincular_empresa_do_convite) e os produtos que exigem um membro (Core,
-- Maestro pago) são tentados de novo nesse momento (aplicar_convites_do_usuario
-- no register-company). Convites antigos, sem empresa, seguem o caminho de
-- antes (garantir_empresa_do_convidado).

ALTER TABLE public.client_invites
  ADD COLUMN IF NOT EXISTS company_id uuid
    REFERENCES shared.companies(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.client_invites.company_id IS
  'Empresa escolhida (ou criada) por quem enviou o convite. Os produtos são liberados nela e o convidado entra nela ao se cadastrar. NULL só em convites anteriores a esta regra.';

CREATE INDEX IF NOT EXISTS client_invites_company_id_idx
  ON public.client_invites (company_id)
  WHERE company_id IS NOT NULL;

-- Convites que já liberaram produtos ou que têm uma empresa preparada para o
-- e-mail (SQL da lista de 25/11): passam a apontar para ela.
UPDATE public.client_invites ci
   SET company_id = ci.produtos_company_id
 WHERE ci.company_id IS NULL
   AND ci.produtos_company_id IS NOT NULL;

UPDATE public.client_invites ci
   SET company_id = c.id
  FROM shared.companies c
  JOIN public.company_contacts cc ON cc.company_id = c.id AND cc.is_primary
 WHERE ci.company_id IS NULL
   AND c.source = 'convite'
   AND lower(btrim(cc.email)) = lower(btrim(ci.client_email))
   AND NOT EXISTS (SELECT 1 FROM shared.users_companies uc WHERE uc.company_id = c.id);

-- ─── Membro entra na empresa, com a parte por pessoa dos produtos ativos ──────
-- grant_company_product só cuida de quem JÁ era membro. Quem entra depois
-- precisa da role (sem ela a pessoa fica fora do portal) e, na Academia, da
-- matrícula (âncora do progresso).
CREATE OR REPLACE FUNCTION public.vincular_usuario_na_empresa(p_user_id uuid, p_company_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'academia', 'pg_temp'
AS $$
BEGIN
  IF p_user_id IS NULL OR p_company_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO shared.users_companies (company_id, user_id)
  VALUES (p_company_id, p_user_id)
  ON CONFLICT (company_id, user_id) DO NOTHING;

  IF EXISTS (SELECT 1 FROM shared.company_entitlements ce
              WHERE ce.company_id = p_company_id AND ce.product = 'academia'
                AND ce.status IN ('active', 'trialing')) THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    SELECT p_user_id, 'academia', 'client'
     WHERE NOT EXISTS (SELECT 1 FROM shared.user_roles_v2 r
                        WHERE r.user_id = p_user_id AND r.product = 'academia')
    ON CONFLICT DO NOTHING;

    INSERT INTO academia.matriculas (user_id, company_id)
    VALUES (p_user_id, p_company_id)
    ON CONFLICT (company_id, user_id) DO UPDATE
      SET status = 'ativa', updated_at = now()
    WHERE academia.matriculas.status <> 'ativa';
  END IF;

  IF EXISTS (SELECT 1 FROM shared.company_entitlements ce
              WHERE ce.company_id = p_company_id AND ce.product = 'vanguard'
                AND ce.status IN ('active', 'trialing')) THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    SELECT p_user_id, 'vanguard', 'client'
     WHERE NOT EXISTS (SELECT 1 FROM shared.user_roles_v2 r
                        WHERE r.user_id = p_user_id AND r.product = 'vanguard')
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

COMMENT ON FUNCTION public.vincular_usuario_na_empresa(uuid, uuid) IS
  'Põe o usuário na empresa (idempotente) e replica a parte por pessoa dos produtos já ativos nela: role de cliente (Academia, Vanguard) e matrícula da Academia.';

REVOKE ALL ON FUNCTION public.vincular_usuario_na_empresa(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vincular_usuario_na_empresa(uuid, uuid) TO service_role;

-- ─── Perfil novo entra na empresa do convite ─────────────────────────────────
-- Chamada pelo trigger profile_entra_na_empresa_do_convite (AFTER INSERT em
-- shared.profiles) e por garantir_empresa_do_convidado.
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

  IF shared.is_staff_v2(p_user_id) THEN
    RETURN NULL;
  END IF;

  SELECT lower(btrim(p.email)) INTO v_email FROM shared.profiles p WHERE p.id = p_user_id;
  IF v_email IS NULL OR v_email = '' THEN
    RETURN NULL;
  END IF;

  -- 1. Empresa escolhida por quem enviou o convite (o mais recente manda).
  SELECT ci.company_id INTO v_id
    FROM public.client_invites ci
   WHERE lower(btrim(ci.client_email)) = v_email
     AND ci.company_id IS NOT NULL
   ORDER BY ci.sent_at DESC
   LIMIT 1;

  IF v_id IS NOT NULL THEN
    PERFORM public.vincular_usuario_na_empresa(p_user_id, v_id);
    RETURN v_id;
  END IF;

  -- 2. Convite antigo, sem empresa: a preparada para este e-mail (nasceu de
  --    convite, sem membros, contato principal = e-mail). Só para quem ainda
  --    não tem empresa nenhuma.
  IF EXISTS (SELECT 1 FROM shared.users_companies uc WHERE uc.user_id = p_user_id) THEN
    RETURN NULL;
  END IF;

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

  PERFORM public.vincular_usuario_na_empresa(p_user_id, v_id);
  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION public.vincular_empresa_do_convite(uuid) IS
  'Põe o usuário na empresa do convite mais recente para o e-mail dele (client_invites.company_id); sem convite com empresa, na empresa preparada para o e-mail (source convite, sem membros, contato principal = e-mail). Replica os efeitos por pessoa dos produtos já ativos. Nunca cria empresa. Devolve o id da empresa ou NULL.';

-- ─── Um convite: empresa, membro e produtos ──────────────────────────────────
-- Roda no envio (cs-send-client-invite) e de novo no cadastro, para os
-- produtos que falharam por falta de membro (Core, Maestro pago).
CREATE OR REPLACE FUNCTION public.aplicar_convite(p_invite_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  r         record;
  v_user    uuid;
  v_company uuid;
  v_claims  text;
  v_sub     text;
  v_erros   text[] := ARRAY[]::text[];
  v_prod    public.product_name;
BEGIN
  SELECT ci.* INTO r
    FROM public.client_invites ci
   WHERE ci.id = p_invite_id
     FOR UPDATE;
  IF NOT FOUND OR NOT r.libera_produtos THEN
    RETURN false;
  END IF;

  SELECT p.id INTO v_user
    FROM shared.profiles p
   WHERE lower(btrim(p.email)) = lower(btrim(r.client_email))
   ORDER BY p.created_at
   LIMIT 1;

  -- Equipe interna não vira cliente (o CS testa o convite no próprio e-mail).
  IF v_user IS NOT NULL AND shared.is_staff_v2(v_user) THEN
    UPDATE public.client_invites
       SET produtos_erro = 'e-mail da equipe interna: nada foi liberado'
     WHERE id = r.id;
    RETURN false;
  END IF;

  v_company := r.company_id;

  -- Convite antigo, sem empresa: a do usuário (sem nenhuma, ganha uma com o
  -- nome dele). Sem conta ainda, fica para o cadastro.
  IF v_company IS NULL AND v_user IS NOT NULL THEN
    PERFORM public.garantir_empresa_do_convidado(v_user);
    SELECT uc.company_id INTO v_company
      FROM shared.users_companies uc
     WHERE uc.user_id = v_user
     ORDER BY uc.granted_at, uc.company_id
     LIMIT 1;
  END IF;
  IF v_company IS NULL THEN
    RETURN false;
  END IF;

  IF v_user IS NOT NULL THEN
    PERFORM public.vincular_usuario_na_empresa(v_user, v_company);
  END IF;

  -- grant_company_product exige um admin/CS em auth.uid(): roda em nome de
  -- quem enviou o convite e devolve a sessão como estava no fim.
  v_claims := current_setting('request.jwt.claims', true);
  v_sub    := current_setting('request.jwt.claim.sub', true);

  FOREACH v_prod IN ARRAY r.products LOOP
    -- Já ativo na empresa: nada a fazer (regravar o Maestro pago trocaria a
    -- assinatura; a parte por pessoa já veio de vincular_usuario_na_empresa).
    IF EXISTS (SELECT 1 FROM shared.company_entitlements ce
                WHERE ce.company_id = v_company AND ce.product = v_prod
                  AND ce.status = 'active') THEN
      CONTINUE;
    END IF;
    BEGIN
      PERFORM set_config('request.jwt.claims',
                         json_build_object('sub', r.sent_by, 'role', 'authenticated')::text, true);
      PERFORM set_config('request.jwt.claim.sub', r.sent_by::text, true);
      PERFORM public.grant_company_product(
        v_company,
        v_prod,
        CASE WHEN v_prod = 'maestro' THEN COALESCE(r.maestro_plan, 'pro') END
      );
    EXCEPTION WHEN others THEN
      v_erros := v_erros || (v_prod::text || ': ' || SQLERRM);
    END;
  END LOOP;

  PERFORM set_config('request.jwt.claims', COALESCE(v_claims, ''), true);
  PERFORM set_config('request.jwt.claim.sub', COALESCE(v_sub, ''), true);

  -- Com falha, produtos_liberados_em fica NULL: o convite segue pendente e é
  -- tentado de novo no cadastro do cliente.
  UPDATE public.client_invites
     SET produtos_company_id   = v_company,
         produtos_erro         = NULLIF(array_to_string(v_erros, '; '), ''),
         produtos_liberados_em = CASE WHEN cardinality(v_erros) = 0 THEN now() END
   WHERE id = r.id;

  RETURN cardinality(v_erros) = 0;
END;
$$;

COMMENT ON FUNCTION public.aplicar_convite(uuid) IS
  'Aplica um convite: põe o convidado (se já tem conta) na empresa do convite e libera nela os produtos marcados, em nome de quem enviou. Produto que falha (ex.: Core sem membro) fica em produtos_erro e o convite segue pendente para o cadastro. Devolve true quando todos os produtos ficaram ativos. Só service_role.';

REVOKE ALL ON FUNCTION public.aplicar_convite(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aplicar_convite(uuid) TO service_role;

-- ─── Convites pendentes de um usuário (register-company) ─────────────────────
CREATE OR REPLACE FUNCTION public.aplicar_convites_do_usuario(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_email text;
  v_total integer := 0;
  r       record;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 0;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('garantir_empresa_do_convidado'), hashtext(p_user_id::text));

  IF shared.is_staff_v2(p_user_id) THEN
    RETURN 0;
  END IF;

  SELECT lower(btrim(p.email)) INTO v_email FROM shared.profiles p WHERE p.id = p_user_id;
  IF v_email IS NULL OR v_email = '' THEN
    RETURN 0;
  END IF;

  FOR r IN
    SELECT ci.id
      FROM public.client_invites ci
     WHERE lower(btrim(ci.client_email)) = v_email
       AND ci.libera_produtos
       AND ci.produtos_liberados_em IS NULL
     ORDER BY ci.sent_at
  LOOP
    IF public.aplicar_convite(r.id) THEN
      v_total := v_total + 1;
    END IF;
  END LOOP;

  RETURN v_total;
END;
$$;

COMMENT ON FUNCTION public.aplicar_convites_do_usuario(uuid) IS
  'Aplica (aplicar_convite) os convites pendentes do e-mail do usuário: client_invites com libera_produtos e sem produtos_liberados_em. Devolve quantos ficaram com todos os produtos ativos. Só service_role (register-company).';

NOTIFY pgrst, 'reload schema';
