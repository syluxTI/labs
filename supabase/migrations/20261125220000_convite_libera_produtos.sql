-- O convite do CS passa a LIBERAR os produtos marcados.
--
-- Até aqui o convite (/vanguard/cadastros › Enviar convite) só registrava a
-- intenção e mandava o e-mail; o CS ainda tinha que achar o cliente em "Sem
-- produtos" e ligar cada produto. Na prática o cliente entrava no BRLabs com
-- tudo no cadeado. Agora os produtos marcados no convite são liberados:
--
--   * no ENVIO, se o e-mail já tem conta (cs-send-client-invite);
--   * no CADASTRO, se ainda não tem (register-company).
--
-- A empresa que recebe os produtos é a empresa do cliente: a mais antiga dele,
-- ou, se ele não tem nenhuma, a criada por garantir_empresa_do_convidado (nome
-- do cliente, resto em branco).
--
-- A liberação usa o próprio grant_company_product, em nome de quem ENVIOU o
-- convite (o CS que marcou os produtos é quem autorizou). Assim valem as mesmas
-- regras de cada produto — plano do Maestro, CS do Core por rodízio, role e
-- matrícula da Academia, trava de Match — sem uma segunda cópia da função.
-- Um produto que falha não impede os outros; o motivo fica em produtos_erro.
--
-- Convites ANTERIORES a esta migration continuam com liberação manual
-- (libera_produtos = false): o CS pode estar segurando um produto de propósito
-- (pagamento, contrato) ou já ter revogado algum depois do convite. Os que
-- precisavam de correção foram tratados um a um.

ALTER TABLE public.client_invites
  ADD COLUMN IF NOT EXISTS maestro_plan text
    CHECK (maestro_plan IS NULL OR maestro_plan IN ('pro', 'business')),
  -- DEFAULT false no ADD: as linhas que já existem ficam manuais; o default
  -- vira true logo abaixo para os convites novos. Reaplicar não mexe em nada
  -- (a coluna já existe e o ADD é pulado).
  ADD COLUMN IF NOT EXISTS libera_produtos boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS produtos_liberados_em timestamptz,
  ADD COLUMN IF NOT EXISTS produtos_company_id uuid
    REFERENCES shared.companies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS produtos_erro text;

ALTER TABLE public.client_invites ALTER COLUMN libera_produtos SET DEFAULT true;

COMMENT ON COLUMN public.client_invites.maestro_plan IS
  'Plano do Maestro marcado no convite (pro/business). NULL quando o convite não tem Maestro.';
COMMENT ON COLUMN public.client_invites.libera_produtos IS
  'true = os produtos do convite são liberados sozinhos (no envio, se já há conta; senão no cadastro). Convites anteriores a esta regra ficaram false (liberação manual).';
COMMENT ON COLUMN public.client_invites.produtos_liberados_em IS
  'Quando os produtos do convite foram liberados. NULL = ainda não (cliente sem conta) ou o convite não libera.';
COMMENT ON COLUMN public.client_invites.produtos_company_id IS
  'Empresa que recebeu os produtos do convite.';
COMMENT ON COLUMN public.client_invites.produtos_erro IS
  'Produtos que falharam ao liberar e o motivo ("core: Nenhum CS disponível..."). NULL = todos liberados.';

CREATE INDEX IF NOT EXISTS client_invites_pendentes_email_idx
  ON public.client_invites (lower(btrim(client_email)))
  WHERE libera_produtos AND produtos_liberados_em IS NULL;

CREATE OR REPLACE FUNCTION public.aplicar_convites_do_usuario(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_email   text;
  v_company uuid;
  v_claims  text;
  v_sub     text;
  v_erros   text[];
  v_prod    public.product_name;
  v_total   integer := 0;
  r         record;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 0;
  END IF;

  -- Mesma trava de garantir_empresa_do_convidado: cadastro e reenvio do
  -- convite ao mesmo tempo não liberam duas vezes.
  PERFORM pg_advisory_xact_lock(hashtext('garantir_empresa_do_convidado'), hashtext(p_user_id::text));

  -- Equipe interna não vira cliente (o CS testa o convite no próprio e-mail).
  IF shared.is_staff_v2(p_user_id) THEN
    RETURN 0;
  END IF;

  SELECT lower(btrim(p.email)) INTO v_email FROM shared.profiles p WHERE p.id = p_user_id;
  IF v_email IS NULL OR v_email = '' THEN
    RETURN 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.client_invites ci
     WHERE lower(btrim(ci.client_email)) = v_email
       AND ci.libera_produtos
       AND ci.produtos_liberados_em IS NULL
  ) THEN
    RETURN 0;
  END IF;

  -- Sem empresa: ganha a dele (ou entra na preparada para o e-mail).
  PERFORM public.garantir_empresa_do_convidado(p_user_id);

  SELECT uc.company_id INTO v_company
    FROM shared.users_companies uc
   WHERE uc.user_id = p_user_id
   ORDER BY uc.granted_at, uc.company_id
   LIMIT 1;

  IF v_company IS NULL THEN
    RETURN 0;
  END IF;

  -- grant_company_product exige um admin/CS em auth.uid(): roda em nome de
  -- quem enviou o convite e devolve a sessão como estava no fim.
  v_claims := current_setting('request.jwt.claims', true);
  v_sub    := current_setting('request.jwt.claim.sub', true);

  FOR r IN
    SELECT ci.id, ci.sent_by, ci.products, ci.maestro_plan
      FROM public.client_invites ci
     WHERE lower(btrim(ci.client_email)) = v_email
       AND ci.libera_produtos
       AND ci.produtos_liberados_em IS NULL
     ORDER BY ci.sent_at
       FOR UPDATE
  LOOP
    v_erros := ARRAY[]::text[];

    FOREACH v_prod IN ARRAY r.products LOOP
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

    UPDATE public.client_invites
       SET produtos_liberados_em = now(),
           produtos_company_id   = v_company,
           produtos_erro         = NULLIF(array_to_string(v_erros, '; '), '')
     WHERE id = r.id;

    v_total := v_total + 1;
  END LOOP;

  RETURN v_total;
END;
$$;

COMMENT ON FUNCTION public.aplicar_convites_do_usuario(uuid) IS
  'Libera na empresa do usuário os produtos dos convites pendentes do e-mail dele (client_invites com libera_produtos e sem produtos_liberados_em), via grant_company_product em nome de quem enviou. Cria a empresa se ele não tiver. Devolve quantos convites aplicou. Só service_role (edge functions).';

REVOKE ALL ON FUNCTION public.aplicar_convites_do_usuario(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aplicar_convites_do_usuario(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
