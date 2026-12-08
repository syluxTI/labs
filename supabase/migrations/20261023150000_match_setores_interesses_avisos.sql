-- BRL Match — setores, interesses e aviso de "nova empresa do seu interesse".
--
-- 1. Setores: o catálogo match.industries (até aqui só a equipe usava, com 2
--    itens) vira a lista de setores do Match, semeada abaixo — a equipe segue
--    podendo criar/remover setores. A empresa marca o próprio setor
--    (profiles.industry_id, agora também pelo cliente no app) e os setores com
--    que quer fazer negócio (match.profile_interest_sectors).
-- 2. Aviso de nova empresa: quando um perfil fica publicado com setor pela
--    primeira vez, o trigger match.kick_new_company_alerts chama a edge
--    function match-interest-alerts. Ela cria um aviso por empresa interessada
--    naquele setor (match.new_company_alerts) e manda push + WhatsApp (pela
--    uazapi do Match, com os botões Match / Recomendar / Ignorar). O id do
--    aviso vai no botão e volta no clique (edge function
--    match-whatsapp-webhook). Os avisos dos
--    últimos dias também sobem a empresa para o topo do Descobrir de quem foi
--    avisado (até dar Match ou Ignorar).
--    match.new_company_alert_runs marca quem já foi anunciado (uma vez por
--    empresa); as empresas publicadas hoje entram como já anunciadas, para o
--    deploy não disparar avisos de empresas antigas.
-- 3. Template de WhatsApp "new_company_interest" (Admin › Notificações).
--
-- Produção precisa do segredo `match_alerts_secret` no vault (o mesmo valor
-- de MATCH_ALERTS_SECRET nas edge functions). Sem ele o trigger só registra um
-- WARNING e não avisa ninguém — publicar o perfil nunca falha por causa disso.

-- ── 1. Setores ──────────────────────────────────────────────────────────────
INSERT INTO match.industries (name, name_normalized)
SELECT s, lower(btrim(s))
  FROM unnest(ARRAY[
    'Agronegócio',
    'Alimentação e bebidas',
    'Arquitetura e engenharia',
    'Automotivo',
    'Beleza e estética',
    'Comércio e varejo',
    'Comunicação e marketing',
    'Construção civil',
    'Consultoria e gestão',
    'Contabilidade',
    'Educação',
    'Energia e sustentabilidade',
    'Esporte e bem-estar',
    'Eventos',
    'Finanças e seguros',
    'Imobiliário',
    'Indústria',
    'Jurídico',
    'Logística e transporte',
    'Moda e vestuário',
    'Pets',
    'Recursos humanos',
    'Saúde',
    'Segurança',
    'Serviços gerais',
    'Tecnologia',
    'Turismo e hotelaria'
  ]) AS s
ON CONFLICT (name_normalized) DO NOTHING;

COMMENT ON COLUMN match.profiles.industry_id IS
  'Setor da empresa (match.industries). A própria empresa escolhe no app; a equipe também pode ajustar.';

CREATE TABLE IF NOT EXISTS match.profile_interest_sectors (
  profile_id  uuid NOT NULL REFERENCES match.profiles(id) ON DELETE CASCADE,
  industry_id uuid NOT NULL REFERENCES match.industries(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, industry_id)
);

COMMENT ON TABLE match.profile_interest_sectors IS
  'Setores com que a empresa quer fazer negócio. Quando uma empresa de um desses setores publica o perfil pela primeira vez, a empresa é avisada (match.new_company_alerts).';

CREATE INDEX IF NOT EXISTS profile_interest_sectors_industry_idx
  ON match.profile_interest_sectors (industry_id);

ALTER TABLE match.profile_interest_sectors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Empresa gerencia os próprios interesses, equipe todos" ON match.profile_interest_sectors;
CREATE POLICY "Empresa gerencia os próprios interesses, equipe todos" ON match.profile_interest_sectors
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_internal_staff(auth.uid()))
    OR (
      (SELECT public.is_active_member(auth.uid()))
      AND EXISTS (
        SELECT 1 FROM match.profiles p
         WHERE p.id = profile_interest_sectors.profile_id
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
         WHERE p.id = profile_interest_sectors.profile_id
           AND p.company_id IN (SELECT shared.my_company_ids())
      )
    )
  );

GRANT SELECT, INSERT, DELETE ON match.profile_interest_sectors TO authenticated;

-- ── 2. Avisos de nova empresa ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS match.new_company_alerts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- A empresa que acabou de publicar o perfil.
  new_company_id  uuid NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  -- A empresa avisada (tem o setor da nova como interesse).
  to_company_id   uuid NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  industry_id     uuid REFERENCES match.industries(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  push_status     text,
  whatsapp_status text,
  -- Quando a empresa avisada deu match pelo botão do WhatsApp.
  matched_at      timestamptz,
  -- Quando tocou "Ignorar" (a empresa nova sai do topo do Descobrir dela).
  ignored_at      timestamptz,
  UNIQUE (new_company_id, to_company_id)
);

COMMENT ON TABLE match.new_company_alerts IS
  'Um aviso por (nova empresa → empresa interessada no setor dela). O id vai nos botões Match / Recomendar / Ignorar do WhatsApp e volta no clique (edge function match-whatsapp-webhook). Escrita só pelas edge functions.';

CREATE INDEX IF NOT EXISTS new_company_alerts_to_company_idx
  ON match.new_company_alerts (to_company_id, created_at DESC);

ALTER TABLE match.new_company_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Empresa vê os avisos que recebeu, equipe todos" ON match.new_company_alerts;
CREATE POLICY "Empresa vê os avisos que recebeu, equipe todos" ON match.new_company_alerts
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_internal_staff(auth.uid()))
    OR (
      (SELECT public.is_active_member(auth.uid()))
      AND to_company_id IN (SELECT shared.my_company_ids())
    )
  );

GRANT SELECT ON match.new_company_alerts TO authenticated;

CREATE TABLE IF NOT EXISTS match.new_company_alert_runs (
  company_id  uuid PRIMARY KEY REFERENCES shared.companies(id) ON DELETE CASCADE,
  industry_id uuid REFERENCES match.industries(id) ON DELETE SET NULL,
  ran_at      timestamptz NOT NULL DEFAULT now(),
  recipients  integer NOT NULL DEFAULT 0,
  note        text
);

COMMENT ON TABLE match.new_company_alert_runs IS
  'Empresas já anunciadas às interessadas no setor (uma vez por empresa). A edge function match-interest-alerts insere a linha antes de avisar, o que impede aviso em dobro.';

ALTER TABLE match.new_company_alert_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Equipe lê as empresas anunciadas" ON match.new_company_alert_runs;
CREATE POLICY "Equipe lê as empresas anunciadas" ON match.new_company_alert_runs
  FOR SELECT TO authenticated
  USING ((SELECT public.is_internal_staff(auth.uid())));

GRANT SELECT ON match.new_company_alert_runs TO authenticated;

-- Quem já está publicado não é "nova empresa".
INSERT INTO match.new_company_alert_runs (company_id, industry_id, note)
SELECT company_id, industry_id, 'publicada antes dos avisos de interesse'
  FROM match.profiles
 WHERE is_published
ON CONFLICT (company_id) DO NOTHING;

-- Acesso ao Match exigido pelo banco, como nas demais tabelas do schema
-- (20261019120000_match_pwa_acesso_swipes_push).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['profile_interest_sectors', 'new_company_alerts', 'new_company_alert_runs']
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

-- Gancho: perfil publicado + com setor + ainda não anunciado → edge function.
-- Mesmo padrão de core.kick_analise_imersao: SECURITY DEFINER para ler o
-- vault, fire-and-forget e nunca quebra o salvamento do perfil. A URL pode ser
-- trocada pelo secret `match_alerts_function_url` (stack local).
CREATE OR REPLACE FUNCTION match.kick_new_company_alerts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'match', 'public', 'pg_temp'
AS $$
DECLARE
  v_secret text;
  v_url    text;
BEGIN
  IF NOT new.is_published OR new.industry_id IS NULL THEN
    RETURN new;
  END IF;
  IF tg_op = 'UPDATE' AND old.is_published AND old.industry_id IS NOT DISTINCT FROM new.industry_id THEN
    RETURN new;
  END IF;
  IF EXISTS (SELECT 1 FROM match.new_company_alert_runs r WHERE r.company_id = new.company_id) THEN
    RETURN new;
  END IF;

  BEGIN
    SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets WHERE name = 'match_alerts_secret';
    IF v_secret IS NULL THEN
      RAISE WARNING 'kick_new_company_alerts: secret match_alerts_secret ausente, avisos não enviados (empresa %)', new.company_id;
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
      body := jsonb_build_object('company_id', new.company_id),
      timeout_milliseconds := 60000
    );
  EXCEPTION WHEN others THEN
    RAISE WARNING 'kick_new_company_alerts falhou (empresa %): %', new.company_id, sqlerrm;
  END;
  RETURN new;
END;
$$;

REVOKE ALL ON FUNCTION match.kick_new_company_alerts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS kick_new_company_alerts ON match.profiles;
CREATE TRIGGER kick_new_company_alerts
  AFTER INSERT OR UPDATE OF is_published, industry_id ON match.profiles
  FOR EACH ROW EXECUTE FUNCTION match.kick_new_company_alerts();

-- ── 3. Template do WhatsApp ─────────────────────────────────────────────────
ALTER TABLE match.notification_templates
  DROP CONSTRAINT IF EXISTS notification_templates_key_check;
ALTER TABLE match.notification_templates
  ADD CONSTRAINT notification_templates_key_check
  CHECK (key = ANY (ARRAY['match_received', 'match_mutual', 'referral_joined', 'new_company_interest']));

INSERT INTO match.notification_templates (key, channel, body, variables, enabled)
VALUES (
  'new_company_interest',
  'whatsapp',
  E'✨ *Nova empresa do seu interesse no BRL Match!*\n\n*{{company_name}}* ({{sector}}) acabou de entrar na rede.\n{{pitch_text}}\nVer o perfil: {{profile_url}}\n\n*Match*: quero fazer negócio — se ela também der match, vocês já podem conversar.\n*Recomendar*: indicar a {{company_name}} para alguém.\n*Ignorar*: não tenho interesse agora.',
  '["recipient_name", "company_name", "sector", "pitch_text", "profile_url"]'::jsonb,
  true
)
ON CONFLICT (key, channel) DO NOTHING;
