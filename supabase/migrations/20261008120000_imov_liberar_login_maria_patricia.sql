-- IMOV — libera o LOGIN de Maria Patricia dos Santos Cunha
-- (admimovbsb@gmail.com), equiparando-a às outras contas da empresa IMOV.
--
-- Pedido da equipe (2026-10-08). É uma migration de DADOS: ao mergear na
-- `main` roda em PRODUÇÃO.
--
-- DIAGNÓSTICO — o vínculo com a empresa já estava TODO correto. Ela já tem:
--   * `shared.users_companies` → IMOV (e46683e7-…), de onde herda os
--     entitlements ATIVOS da empresa (core, match, maestro, salus) via
--     `get_my_products()` / `shared.has_product_access()`. Acesso a produto
--     neste schema é derivado de users_companies ⋈ company_entitlements, e
--     não de linha por usuário — então nada a fazer aqui.
--   * `shared.profiles` com is_active e is_active_core = true.
--   * `core.engagement_participants` ATIVO no engajamento da IMOV
--     (a37657e7-…), cargo 'Gerente da clínica IMOV'.
--
-- O que faltava eram duas coisas, ambas FORA do vínculo com a empresa:
--
--   1. O EMAIL NUNCA FOI CONFIRMADO. Ela foi convidada em 2026-06-11
--      (`invited_at` e `confirmation_sent_at` carimbados) e nunca clicou no
--      link, então `email_confirmed_at` ficou NULL e o GoTrue recusa o
--      sign-in. Esse é o bloqueio duro: das 1217 contas em produção,
--      ZERO jamais logaram sem o email confirmado — confirmação é exigida.
--      `last_sign_in_at` dela é NULL até hoje.
--
--   2. NENHUMA linha em `shared.user_roles_v2`. As outras contas da IMOV têm
--      `vanguard=client` (+ `maestro=client`), e é a de product='vanguard'
--      que `useUserRole()` (src/hooks/useCompany.tsx) lê como role global do
--      app. Sem ela o AuthContext cai no fallback
--      `isClient = !isStaff && isAuthenticated` — funciona, mas por acidente;
--      com a linha, a role é explícita como nas outras contas.
--
-- O QUE ESTA MIGRATION FAZ:
--   1. Carimba `email_confirmed_at` (só se NULL). `confirmed_at` é coluna
--      GENERATED (LEAST(email_confirmed_at, phone_confirmed_at)) — não é
--      tocada, o Postgres a recalcula sozinha.
--   2. Insere `maestro=client` e `vanguard=client` em `shared.user_roles_v2`
--      — exatamente o conjunto do Marco (marcobalduino@gmail.com), sócio da
--      mesma empresa, que entra sem problema. PK é (user_id, product, role),
--      daí o ON CONFLICT DO NOTHING; o trigger `on_v2_staff_role_assigned`
--      é no-op para role='client' (só materializa staff_profiles).
--
-- O QUE NÃO FAZ, de propósito:
--   * NÃO define senha. Ela segue com a senha aleatória do bootstrap, que
--     ninguém conhece. Com o email confirmado, o "Esqueci minha senha" da
--     tela de login passa a funcionar e ela define a própria senha pelo
--     fluxo branded (/reset-password).
--   * NÃO atribui `pilar_responsavel`. Ela é MEMBRO da empresa, não líder de
--     pilar — igualzinho ao Marco, cujo `pilar_responsavel` também é NULL.
--     Atribuir um pilar mudaria o papel dela na metodologia do CORE.
--   * NÃO mexe em `salus`/`core`/`match` roles: salus e maestro se
--     auto-curam no primeiro acesso (`ensure_user_role`), e a role de CORE é
--     derivada de engagement_participants / vínculo de empresa, não de
--     user_roles_v2 (o Marco também não tem linha de core).
--
-- Chaveada pelo e-mail (o user_id não é conhecido fora de produção). Onde o
-- usuário não existe — banco local, preview — o bloco não faz nada.

DO $$
DECLARE
  v_email constant text := 'admimovbsb@gmail.com';
  v_qtd   int;
  v_user  uuid;
  v_conf  timestamptz;
  v_roles int;
BEGIN
  SELECT count(*), (array_agg(u.id ORDER BY u.created_at))[1]
    INTO v_qtd, v_user
    FROM auth.users u
   WHERE lower(u.email) = v_email;

  IF v_qtd = 0 THEN
    RAISE NOTICE 'Login IMOV: usuário % não existe neste banco — nada a fazer.', v_email;
    RETURN;
  ELSIF v_qtd > 1 THEN
    RAISE NOTICE 'Login IMOV: % contas com o e-mail % — ambíguo, nada liberado.', v_qtd, v_email;
    RETURN;
  END IF;

  -- 1. Confirma o email ---------------------------------------------------------
  -- Único bloqueio real do sign-in. Idempotente: só carimba se estiver NULL,
  -- para não reescrever a data de quem já confirmou de verdade.
  UPDATE auth.users
     SET email_confirmed_at = now(),
         updated_at         = now()
   WHERE id = v_user
     AND email_confirmed_at IS NULL;

  SELECT email_confirmed_at INTO v_conf FROM auth.users WHERE id = v_user;

  -- 2. Roles espelhando as outras contas da IMOV --------------------------------
  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES
    (v_user, 'maestro'::public.product_name,  'client'::shared.app_role_v2),
    (v_user, 'vanguard'::public.product_name, 'client'::shared.app_role_v2)
  ON CONFLICT (user_id, product, role) DO NOTHING;

  SELECT count(*) INTO v_roles
    FROM shared.user_roles_v2 WHERE user_id = v_user;

  RAISE NOTICE 'Login IMOV: % liberado (email_confirmed_at=%, % role(s) em user_roles_v2). Senha: via "Esqueci minha senha".',
    v_email, v_conf, v_roles;
END $$;
