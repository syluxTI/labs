-- Convidado pelo CS sem empresa ganha uma empresa com o próprio nome.
--
-- O problema: desde o BRL-310 o /cadastro cria só a CONTA, e a empresa nasce
-- depois, quando o próprio cliente a cadastra em /selecionar-empresa. Só que
-- produto é liberado POR EMPRESA (shared.company_entitlements) e a tela de
-- liberar acesso (/vanguard/cadastros, abas "Sem produtos"/"Com produtos")
-- lista EMPRESAS. Quem aceitou o convite e não cadastrou empresa ficava só em
-- "Convites enviados": o CS não tinha onde ligar a Academia e o cliente via
-- todos os produtos com cadeado.
--
-- A regra: convidado (e-mail em public.client_invites), sem nenhuma empresa e
-- que não é da equipe interna ganha uma empresa com o NOME DO CLIENTE e o resto
-- em branco (CNPJ, segmento, site... ficam null para preencher depois). Ela
-- aparece em "Sem produtos" e o CS libera os produtos por lá, como sempre — o
-- convite continua não liberando produto sozinho.
--
-- Quem chama:
--   * register-company, logo após criar a conta (convidado que se cadastra);
--   * cs-send-client-invite, logo após gravar o convite (cliente que já tinha
--     conta antes de ser convidado);
--   * o backfill no fim deste arquivo (quem já está nessa situação).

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

  -- Duas chamadas ao mesmo tempo (cadastro + reenvio do convite) não podem
  -- criar duas empresas: serializa por usuário e decide depois do lock.
  PERFORM pg_advisory_xact_lock(hashtext('garantir_empresa_do_convidado'), hashtext(p_user_id::text));

  -- Já pertence a alguma empresa: é ela que recebe os produtos.
  IF EXISTS (SELECT 1 FROM shared.users_companies uc WHERE uc.user_id = p_user_id) THEN
    RETURN NULL;
  END IF;

  -- Equipe interna nunca vira cliente de uma empresa (mesma trava do BRL-300).
  -- O CS costuma mandar convite de teste para o próprio e-mail.
  IF shared.is_staff_v2(p_user_id) THEN
    RETURN NULL;
  END IF;

  SELECT lower(btrim(p.email)), NULLIF(btrim(p.full_name), ''), NULLIF(btrim(p.phone), '')
    INTO v_email, v_nome, v_phone
    FROM shared.profiles p
   WHERE p.id = p_user_id;

  IF v_email IS NULL OR v_email = '' THEN
    RETURN NULL;
  END IF;

  -- Só convidados. Nome: o que o cliente digitou no cadastro; sem ele, o do
  -- convite; sem os dois, a parte local do e-mail.
  SELECT COALESCE(v_nome, NULLIF(btrim(ci.client_name), ''), split_part(v_email, '@', 1))
    INTO v_nome
    FROM public.client_invites ci
   WHERE lower(btrim(ci.client_email)) = v_email
   ORDER BY ci.sent_at DESC
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Mesmos defaults da empresa que o cliente cria sozinho (create_my_company):
  -- fora do pipeline CS, inativa até alguém liberar o Vanguard.
  INSERT INTO shared.companies (name, source, journey_status, is_active)
  VALUES (v_nome, 'convite', 'client_registered', false)
  RETURNING id INTO v_id;

  INSERT INTO shared.users_companies (company_id, user_id)
  VALUES (v_id, p_user_id)
  ON CONFLICT (company_id, user_id) DO NOTHING;

  -- Contato principal = o próprio cliente, para o card de "Sem produtos" mostrar
  -- quem é a pessoa (e a busca por nome achá-la).
  INSERT INTO public.company_contacts (company_id, name, email, phone, is_primary, is_decision_maker)
  VALUES (v_id, v_nome, v_email, v_phone, true, true);

  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION public.garantir_empresa_do_convidado(uuid) IS
  'Convidado pelo CS (public.client_invites) sem nenhuma empresa e fora da equipe interna ganha uma empresa com o próprio nome (demais campos null) e pertença nela, para aparecer em /vanguard/cadastros › Sem produtos. Devolve o id da empresa criada ou NULL quando não havia nada a fazer. Só service_role (edge functions).';

REVOKE ALL ON FUNCTION public.garantir_empresa_do_convidado(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.garantir_empresa_do_convidado(uuid) TO service_role;

-- Backfill: convidados que já criaram a conta e ficaram sem empresa.
DO $$
DECLARE
  v_criadas int := 0;
  r record;
BEGIN
  FOR r IN
    SELECT p.id
      FROM shared.profiles p
     WHERE EXISTS (
             SELECT 1 FROM public.client_invites ci
              WHERE lower(btrim(ci.client_email)) = lower(btrim(p.email))
           )
       AND NOT EXISTS (SELECT 1 FROM shared.users_companies uc WHERE uc.user_id = p.id)
  LOOP
    IF public.garantir_empresa_do_convidado(r.id) IS NOT NULL THEN
      v_criadas := v_criadas + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'garantir_empresa_do_convidado: % empresa(s) criada(s) para convidados sem empresa', v_criadas;
END;
$$;

NOTIFY pgrst, 'reload schema';
