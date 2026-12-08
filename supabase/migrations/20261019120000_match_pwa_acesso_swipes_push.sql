-- BRL Match PWA (/m) — base de dados.
--
-- 1. Acesso ao Match passa a ser exigido também pelo BANCO. Até aqui só as
--    telas conferiam a liberação do produto (useMatchAccess); as policies do
--    schema match só pediam "usuário ativo + empresa". Uma policy RESTRICTIVE
--    (somada com AND às existentes, sem reescrevê-las) em cada tabela exige
--    shared.has_product_access(uid, 'match'): liberação ativa/em teste de uma
--    empresa do usuário, ou equipe interna. `branding` fica de fora — o tile do
--    /produtos lê a marca para quem ainda não tem o Match.
-- 2. match.swipes — "pular" do deck do Descobrir (some por 30 dias; a janela é
--    aplicada na leitura).
-- 3. match.push_subscriptions + match.notification_prefs — notificações push
--    do PWA. Escrita das inscrições só via RPC (o endpoint pertence ao
--    aparelho: quem loga no mesmo navegador assume a inscrição).
-- 4. match.mark_received_interests_read — o cliente não tinha como marcar os
--    matches recebidos como lidos (UPDATE em interests é só da equipe), então
--    o contador de não lidos nunca zerava.

-- ── 2. Pulos do deck ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS match.swipes (
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_company_id uuid NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  -- Empresa ativa de quem pulou, no momento do pulo (contexto/relatórios).
  company_id        uuid REFERENCES shared.companies(id) ON DELETE SET NULL,
  action            text NOT NULL DEFAULT 'pass' CHECK (action IN ('pass')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, target_company_id)
);

COMMENT ON TABLE match.swipes IS
  'Empresas que o usuário pulou no Descobrir do PWA (/m). O deck esconde o pulo por 30 dias a partir de created_at; pular de novo renova a data.';

CREATE INDEX IF NOT EXISTS swipes_user_created_idx ON match.swipes (user_id, created_at DESC);

ALTER TABLE match.swipes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuário gerencia os próprios pulos" ON match.swipes;
CREATE POLICY "Usuário gerencia os próprios pulos" ON match.swipes
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON match.swipes TO authenticated;

-- ── 3. Push ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS match.push_subscriptions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint     text NOT NULL UNIQUE,
  p256dh       text NOT NULL,
  auth         text NOT NULL,
  user_agent   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE match.push_subscriptions IS
  'Aparelhos inscritos para receber push do PWA do Match. Escrita via match.save_push_subscription / match.delete_push_subscription; envio pelas edge functions (service role).';

CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON match.push_subscriptions (user_id);

ALTER TABLE match.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuário vê as próprias inscrições" ON match.push_subscriptions;
CREATE POLICY "Usuário vê as próprias inscrições" ON match.push_subscriptions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

GRANT SELECT ON match.push_subscriptions TO authenticated;

CREATE TABLE IF NOT EXISTS match.notification_prefs (
  user_id        uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  push_matches   boolean NOT NULL DEFAULT true,
  push_messages  boolean NOT NULL DEFAULT true,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE match.notification_prefs IS
  'Preferências de push do PWA do Match por usuário. Sem linha = tudo ligado.';

ALTER TABLE match.notification_prefs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuário gerencia as próprias preferências" ON match.notification_prefs;
CREATE POLICY "Usuário gerencia as próprias preferências" ON match.notification_prefs
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON match.notification_prefs TO authenticated;

CREATE OR REPLACE FUNCTION match.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF NOT shared.has_product_access(auth.uid(), 'match'::public.product_name) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF coalesce(p_endpoint, '') !~ '^https://' OR coalesce(p_p256dh, '') = '' OR coalesce(p_auth, '') = '' THEN
    RAISE EXCEPTION 'invalid_subscription';
  END IF;

  INSERT INTO match.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  VALUES (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id      = EXCLUDED.user_id,
        p256dh       = EXCLUDED.p256dh,
        auth         = EXCLUDED.auth,
        user_agent   = EXCLUDED.user_agent,
        last_seen_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION match.delete_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM match.push_subscriptions
   WHERE endpoint = p_endpoint AND user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION match.save_push_subscription(text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION match.delete_push_subscription(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION match.save_push_subscription(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION match.delete_push_subscription(text) TO authenticated;

-- ── 4. Marcar matches recebidos como lidos ──────────────────────────────────
CREATE OR REPLACE FUNCTION match.mark_received_interests_read(p_company_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF NOT public.is_internal_staff(auth.uid())
     AND NOT (
       p_company_id IN (SELECT shared.my_company_ids())
       AND shared.has_product_access(auth.uid(), 'match'::public.product_name)
     ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  UPDATE match.interests
     SET read_at = now()
   WHERE to_company_id = p_company_id
     AND read_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION match.mark_received_interests_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION match.mark_received_interests_read(uuid) TO authenticated;

-- ── 1. Acesso ao Match exigido pelo banco ───────────────────────────────────
-- Uma policy RESTRICTIVE por tabela do schema (exceto branding). O subselect
-- faz o Postgres avaliar a função uma vez por consulta, não por linha.
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT table_name
      FROM information_schema.tables
     WHERE table_schema = 'match'
       AND table_type = 'BASE TABLE'
       AND table_name <> 'branding'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON match.%I', 'Match: exige acesso ao produto', t);
    EXECUTE format(
      'CREATE POLICY %I ON match.%I AS RESTRICTIVE FOR ALL TO authenticated, anon '
      'USING ((SELECT shared.has_product_access(auth.uid(), %L::public.product_name))) '
      'WITH CHECK ((SELECT shared.has_product_access(auth.uid(), %L::public.product_name)))',
      'Match: exige acesso ao produto', t, 'match', 'match'
    );
  END LOOP;
END $$;

-- Arquivos do Match (fotos de perfil/produto e anexos das conversas): mesma
-- exigência para ler/gravar pela API. As URLs públicas do match-vanguard
-- (logos, fotos) seguem abertas — servem a vitrine e os e-mails.
DROP POLICY IF EXISTS "Match: arquivos exigem acesso ao produto" ON storage.objects;
CREATE POLICY "Match: arquivos exigem acesso ao produto" ON storage.objects
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    bucket_id NOT IN ('match-dm', 'match-vanguard')
    OR (SELECT shared.has_product_access(auth.uid(), 'match'::public.product_name))
  )
  WITH CHECK (
    bucket_id NOT IN ('match-dm', 'match-vanguard')
    OR (SELECT shared.has_product_access(auth.uid(), 'match'::public.product_name))
  );
