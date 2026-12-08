-- BRL Match — interesse em produtos e aviso de "produto do seu interesse".
--
-- Além dos setores (20261023150000), a empresa marca os PRODUTOS que procura:
--   • categorias de produto — a mesma lista fechada do cadastro de produto
--     (src/components/match/product-categories.ts), até 10;
--   • palavras-chave livres ("energia solar", "páprica"), comparadas com o nome
--     e a descrição do produto, sem acento e por palavra inteira.
--
-- Quando uma empresa publicada cadastra um produto ativo que casa com o
-- interesse de outra, a interessada é avisada pelos mesmos canais do aviso de
-- nova empresa: push, WhatsApp com os botões Match / Recomendar / Ignorar e a
-- empresa no topo do Descobrir. No máximo UM aviso por par de empresas a cada
-- 24 h — quem sobe o catálogo inteiro de uma vez gera um aviso só.
--
-- O aviso mora na mesma tabela dos avisos de nova empresa
-- (match.new_company_alerts, kind = 'produto'): o webhook dos botões e o
-- Descobrir já leem dali pelo par (empresa anunciada → empresa avisada).

-- ── 0. Normalização de termos ───────────────────────────────────────────────
-- Minúsculas e sem acento, para "Páprica" casar com "paprica". Sem a extensão
-- unaccent (não instalada no projeto): translate() cobre o português.
CREATE OR REPLACE FUNCTION match.normalizar_termo(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT lower(translate(
    coalesce(p, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'
  ));
$$;

-- ── 1. Interesses ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS match.profile_interest_product_categories (
  profile_id uuid NOT NULL REFERENCES match.profiles(id) ON DELETE CASCADE,
  category   text NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, category)
);

COMMENT ON TABLE match.profile_interest_product_categories IS
  'Categorias de produto que a empresa procura (mesma lista do cadastro de produto). Produto novo de outra empresa nessa categoria gera aviso (match.new_company_alerts, kind = produto).';

CREATE INDEX IF NOT EXISTS profile_interest_product_categories_category_idx
  ON match.profile_interest_product_categories (category);

CREATE TABLE IF NOT EXISTS match.profile_interest_keywords (
  profile_id uuid NOT NULL REFERENCES match.profiles(id) ON DELETE CASCADE,
  keyword    text NOT NULL CHECK (char_length(btrim(keyword)) BETWEEN 2 AND 40),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, keyword)
);

COMMENT ON TABLE match.profile_interest_keywords IS
  'Palavras-chave de produto que a empresa procura. Casam com nome + descrição do produto, sem acento e por palavra inteira (match.normalizar_termo).';

-- "Páprica" e "paprica" são a mesma palavra-chave.
CREATE UNIQUE INDEX IF NOT EXISTS profile_interest_keywords_normalizada_uniq
  ON match.profile_interest_keywords (profile_id, match.normalizar_termo(btrim(keyword)));

ALTER TABLE match.profile_interest_product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE match.profile_interest_keywords ENABLE ROW LEVEL SECURITY;

-- Mesma regra dos setores de interesse: a empresa gerencia os próprios, a
-- equipe todos.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['profile_interest_product_categories', 'profile_interest_keywords']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON match.%I', 'Empresa gerencia os próprios interesses, equipe todos', t);
    EXECUTE format($p$
      CREATE POLICY %I ON match.%I
        FOR ALL TO authenticated
        USING (
          (SELECT public.is_internal_staff(auth.uid()))
          OR (
            (SELECT public.is_active_member(auth.uid()))
            AND EXISTS (
              SELECT 1 FROM match.profiles p
               WHERE p.id = %I.profile_id
                 AND p.company_id IN (SELECT shared.my_company_ids())
            )
          )
        )
        WITH CHECK (
          (SELECT public.is_internal_staff(auth.uid()))
          OR (
            (SELECT public.is_active_member(auth.uid()))
            AND EXISTS (
              SELECT 1 FROM match.profiles p
               WHERE p.id = %I.profile_id
                 AND p.company_id IN (SELECT shared.my_company_ids())
            )
          )
        )
    $p$, 'Empresa gerencia os próprios interesses, equipe todos', t, t, t);

    -- Acesso ao Match exigido pelo banco, como nas demais tabelas do schema.
    EXECUTE format('DROP POLICY IF EXISTS %I ON match.%I', 'Match: exige acesso ao produto', t);
    EXECUTE format(
      'CREATE POLICY %I ON match.%I AS RESTRICTIVE FOR ALL TO authenticated, anon '
      'USING ((SELECT shared.has_product_access(auth.uid(), %L::public.product_name))) '
      'WITH CHECK ((SELECT shared.has_product_access(auth.uid(), %L::public.product_name)))',
      'Match: exige acesso ao produto', t, 'match', 'match'
    );
  END LOOP;
END $$;

GRANT SELECT, INSERT, DELETE ON match.profile_interest_product_categories TO authenticated;
GRANT SELECT, INSERT, DELETE ON match.profile_interest_keywords TO authenticated;

-- ── 2. Avisos: a tabela de nova empresa passa a guardar os de produto ───────
ALTER TABLE match.new_company_alerts
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'empresa',
  ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES match.profile_products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS matched_by text,
  ADD COLUMN IF NOT EXISTS matched_term text;

ALTER TABLE match.new_company_alerts DROP CONSTRAINT IF EXISTS new_company_alerts_kind_check;
ALTER TABLE match.new_company_alerts
  ADD CONSTRAINT new_company_alerts_kind_check CHECK (kind IN ('empresa', 'produto'));
ALTER TABLE match.new_company_alerts DROP CONSTRAINT IF EXISTS new_company_alerts_matched_by_check;
ALTER TABLE match.new_company_alerts
  ADD CONSTRAINT new_company_alerts_matched_by_check
  CHECK (matched_by IS NULL OR matched_by IN ('categoria', 'palavra_chave'));

-- Nova empresa continua com UM aviso por par; produto pode avisar o mesmo par
-- de novo (outro dia, outro produto).
ALTER TABLE match.new_company_alerts
  DROP CONSTRAINT IF EXISTS new_company_alerts_new_company_id_to_company_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS new_company_alerts_empresa_par_uniq
  ON match.new_company_alerts (new_company_id, to_company_id)
  WHERE kind = 'empresa';
CREATE INDEX IF NOT EXISTS new_company_alerts_par_recente_idx
  ON match.new_company_alerts (new_company_id, to_company_id, created_at DESC);

COMMENT ON TABLE match.new_company_alerts IS
  'Avisos de interesse no Match. kind = empresa: uma empresa do setor de interesse publicou o perfil (um por par). kind = produto: a empresa cadastrou um produto da categoria/palavra-chave de interesse (product_id, matched_by, matched_term; no máximo um por par a cada 24 h). O id vai nos botões Match / Recomendar / Ignorar do WhatsApp e volta no clique (match-whatsapp-webhook). Escrita só pelas edge functions.';
COMMENT ON COLUMN match.new_company_alerts.new_company_id IS
  'A empresa anunciada: a que publicou o perfil (kind = empresa) ou cadastrou o produto (kind = produto).';

-- ── 3. Quem avisar de um produto novo ───────────────────────────────────────
-- Acha as empresas cujo interesse casa com o produto (categoria primeiro,
-- depois palavra-chave), descarta a própria empresa, quem não tem ninguém com
-- acesso ao Match e quem já recebeu aviso dessa empresa nas últimas p_cooldown,
-- e grava os avisos. Devolve só os avisos criados agora.
--
-- O advisory lock por empresa serializa chamadas paralelas (dois produtos
-- cadastrados juntos), senão as duas passariam pelo intervalo de 24 h.
CREATE OR REPLACE FUNCTION match.claim_product_interest_alerts(
  p_product_id uuid,
  p_cooldown interval DEFAULT interval '24 hours'
)
RETURNS TABLE (alert_id uuid, to_company_id uuid, matched_by text, matched_term text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_company   uuid;
  v_texto     text;
  v_categoria text;
BEGIN
  SELECT p.company_id,
         match.normalizar_termo(pp.name || ' ' || coalesce(pp.description, '')),
         nullif(btrim(pp.category), '')
    INTO v_company, v_texto, v_categoria
    FROM match.profile_products pp
    JOIN match.profiles p ON p.id = pp.profile_id
   WHERE pp.id = p_product_id
     AND pp.status = 'active'
     AND p.is_published;
  IF v_company IS NULL THEN
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('match.product_interest_alerts:' || v_company::text, 0));

  RETURN QUERY
  WITH candidatos AS (
    SELECT ic.profile_id, 'categoria'::text AS por, ic.category AS termo, 1 AS prioridade
      FROM match.profile_interest_product_categories ic
     WHERE v_categoria IS NOT NULL
       AND match.normalizar_termo(btrim(ic.category)) = match.normalizar_termo(v_categoria)
    UNION ALL
    -- Palavra inteira (\m … \M), com os caracteres especiais escapados.
    SELECT k.profile_id, 'palavra_chave', btrim(k.keyword), 2
      FROM match.profile_interest_keywords k
     WHERE v_texto ~ (
       '\m'
       || regexp_replace(match.normalizar_termo(btrim(k.keyword)), '([^[:alnum:][:space:]])', '\\\1', 'g')
       || '\M'
     )
  ),
  por_empresa AS (
    SELECT DISTINCT ON (p.company_id) p.company_id, c.por, c.termo
      FROM candidatos c
      JOIN match.profiles p ON p.id = c.profile_id
     WHERE p.company_id <> v_company
       AND EXISTS (
         SELECT 1
           FROM shared.users_companies uc
          WHERE uc.company_id = p.company_id
            AND shared.has_product_access(uc.user_id, 'match'::public.product_name)
       )
     ORDER BY p.company_id, c.prioridade, c.termo
  ),
  novos AS (
    INSERT INTO match.new_company_alerts AS a
           (new_company_id, to_company_id, kind, product_id, matched_by, matched_term)
    SELECT v_company, e.company_id, 'produto', p_product_id, e.por, e.termo
      FROM por_empresa e
     WHERE NOT EXISTS (
       SELECT 1
         FROM match.new_company_alerts r
        WHERE r.new_company_id = v_company
          AND r.to_company_id = e.company_id
          AND r.created_at > now() - p_cooldown
     )
    RETURNING a.id, a.to_company_id, a.matched_by, a.matched_term
  )
  SELECT n.id, n.to_company_id, n.matched_by, n.matched_term FROM novos n;
END;
$$;

COMMENT ON FUNCTION match.claim_product_interest_alerts(uuid, interval) IS
  'Grava os avisos de "produto do seu interesse" de um produto (match-interest-alerts) e devolve os criados. Um por par de empresas a cada p_cooldown.';

REVOKE ALL ON FUNCTION match.claim_product_interest_alerts(uuid, interval) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION match.claim_product_interest_alerts(uuid, interval) TO service_role;

-- ── 4. Gancho: produto ativo de empresa publicada → edge function ───────────
-- Mesmo padrão de match.kick_new_company_alerts (vault, fire-and-forget, nunca
-- quebra o salvamento). Dispara no cadastro e quando um produto volta a ficar
-- ativo. Produtos cadastrados antes de a empresa publicar o perfil são
-- anunciados pela própria match-interest-alerts, no primeiro publish.
CREATE OR REPLACE FUNCTION match.kick_new_product_alerts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'match', 'public', 'pg_temp'
AS $$
DECLARE
  v_secret text;
  v_url    text;
BEGIN
  IF new.status IS DISTINCT FROM 'active' THEN
    RETURN new;
  END IF;
  IF tg_op = 'UPDATE' AND old.status = 'active' THEN
    RETURN new;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM match.profiles p WHERE p.id = new.profile_id AND p.is_published) THEN
    RETURN new;
  END IF;

  BEGIN
    SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets WHERE name = 'match_alerts_secret';
    IF v_secret IS NULL THEN
      RAISE WARNING 'kick_new_product_alerts: secret match_alerts_secret ausente, avisos não enviados (produto %)', new.id;
      RETURN new;
    END IF;
    SELECT decrypted_secret INTO v_url
      FROM vault.decrypted_secrets WHERE name = 'match_alerts_function_url';

    PERFORM net.http_post(
      url := coalesce(v_url, 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/match-interest-alerts'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_secret
      ),
      body := jsonb_build_object('product_id', new.id),
      timeout_milliseconds := 60000
    );
  EXCEPTION WHEN others THEN
    RAISE WARNING 'kick_new_product_alerts falhou (produto %): %', new.id, sqlerrm;
  END;
  RETURN new;
END;
$$;

REVOKE ALL ON FUNCTION match.kick_new_product_alerts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS kick_new_product_alerts ON match.profile_products;
CREATE TRIGGER kick_new_product_alerts
  AFTER INSERT OR UPDATE OF status ON match.profile_products
  FOR EACH ROW EXECUTE FUNCTION match.kick_new_product_alerts();

-- ── 5. Template do WhatsApp ─────────────────────────────────────────────────
ALTER TABLE match.notification_templates
  DROP CONSTRAINT IF EXISTS notification_templates_key_check;
ALTER TABLE match.notification_templates
  ADD CONSTRAINT notification_templates_key_check
  CHECK (key = ANY (ARRAY['match_received', 'match_mutual', 'referral_joined', 'new_company_interest', 'new_product_interest']));

INSERT INTO match.notification_templates (key, channel, body, variables, enabled)
VALUES (
  'new_product_interest',
  'whatsapp',
  E'🛍️ *Produto do seu interesse no BRL Match!*\n\n*{{company_name}}* cadastrou *{{product_name}}*{{product_category}}.\nVocê marcou {{match_reason}} nos seus interesses.\nVer a empresa e o produto: {{profile_url}}\n\n*Match*: quero fazer negócio — se ela também der match, vocês já podem conversar.\n*Recomendar*: indicar a {{company_name}} para alguém.\n*Ignorar*: não tenho interesse agora.',
  '["recipient_name", "company_name", "product_name", "product_category", "match_reason", "profile_url"]'::jsonb,
  true
)
ON CONFLICT (key, channel) DO NOTHING;
