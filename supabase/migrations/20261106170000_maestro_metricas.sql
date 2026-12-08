-- Maestro › Métricas: conexões com Meta Business, Google Ads e GA4 e os
-- snapshots importados, para cruzar com o que o aluno declarou nas atividades.
--
-- Três tabelas:
--   metric_connections        — uma por (usuário, plataforma, conta). O que a
--                               UI lê: status, conta escolhida, última sync.
--   metric_connection_secrets — access/refresh token. RLS ligada SEM policy:
--                               só a service_role (edge functions) lê/escreve.
--   metric_snapshots          — resultado normalizado de cada sync (jsonb no
--                               formato MetricSnapshot de src/lib/maestro/metricas.ts).
--
-- Quem conecta é o usuário; sócios do mesmo workspace Maestro enxergam a
-- conexão e os snapshots (mesma regra das submissões, BRL-223).

CREATE TABLE IF NOT EXISTS maestro.metric_connections (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id    uuid REFERENCES shared.companies(id) ON DELETE SET NULL,
  provider      text NOT NULL CHECK (provider IN ('meta', 'google_ads', 'ga4')),
  -- Identidade de quem autorizou na plataforma (e-mail/nome), para a pessoa
  -- reconhecer se entrou com a conta certa.
  identity      jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Contas/propriedades que a autorização enxerga: [{id, name, ...}].
  account_options jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Conta escolhida para importar (null até a pessoa escolher, quando há várias).
  account_id    text,
  account_name  text,
  status        text NOT NULL DEFAULT 'connected'
                CHECK (status IN ('connected', 'needs_account', 'expired', 'error')),
  last_sync_at  timestamptz,
  last_error    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_maestro_metric_connections_user_provider
  ON maestro.metric_connections (user_id, provider);
CREATE INDEX IF NOT EXISTS idx_maestro_metric_connections_company
  ON maestro.metric_connections (company_id);

CREATE TABLE IF NOT EXISTS maestro.metric_connection_secrets (
  connection_id uuid PRIMARY KEY REFERENCES maestro.metric_connections(id) ON DELETE CASCADE,
  access_token  text,
  refresh_token text,
  expires_at    timestamptz,
  scopes        text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS maestro.metric_snapshots (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES maestro.metric_connections(id) ON DELETE CASCADE,
  period_start  date NOT NULL,
  period_end    date NOT NULL,
  data          jsonb NOT NULL,
  fetched_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_maestro_metric_snapshots_connection
  ON maestro.metric_snapshots (connection_id, fetched_at DESC);

DROP TRIGGER IF EXISTS trg_metric_connections_touch_updated_at ON maestro.metric_connections;
CREATE TRIGGER trg_metric_connections_touch_updated_at
  BEFORE UPDATE ON maestro.metric_connections
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_touch_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
ALTER TABLE maestro.metric_connections        ENABLE ROW LEVEL SECURITY;
ALTER TABLE maestro.metric_connection_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE maestro.metric_snapshots          ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Workspace reads metric connections" ON maestro.metric_connections;
CREATE POLICY "Workspace reads metric connections" ON maestro.metric_connections
  FOR SELECT TO authenticated
  USING (maestro.same_workspace((SELECT auth.uid()), user_id) OR maestro.is_admin());

-- A pessoa escolhe a conta (account_id/account_name) pela UI; o resto é da
-- edge function (service_role, que não passa por RLS).
DROP POLICY IF EXISTS "Owner updates own metric connection" ON maestro.metric_connections;
CREATE POLICY "Owner updates own metric connection" ON maestro.metric_connections
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner deletes own metric connection" ON maestro.metric_connections;
CREATE POLICY "Owner deletes own metric connection" ON maestro.metric_connections
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR maestro.is_admin());

-- metric_connection_secrets: nenhuma policy de propósito (só service_role).

DROP POLICY IF EXISTS "Workspace reads metric snapshots" ON maestro.metric_snapshots;
CREATE POLICY "Workspace reads metric snapshots" ON maestro.metric_snapshots
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM maestro.metric_connections c
     WHERE c.id = metric_snapshots.connection_id
       AND (maestro.same_workspace((SELECT auth.uid()), c.user_id) OR maestro.is_admin())
  ));

GRANT SELECT, UPDATE, DELETE ON maestro.metric_connections TO authenticated;
GRANT SELECT ON maestro.metric_snapshots TO authenticated;
GRANT ALL ON maestro.metric_connections, maestro.metric_connection_secrets, maestro.metric_snapshots TO service_role;

COMMENT ON TABLE maestro.metric_connections IS
  'Maestro › Métricas: conexão OAuth do aluno com Meta Business / Google Ads / GA4. Tokens ficam em metric_connection_secrets (service_role only).';
COMMENT ON TABLE maestro.metric_snapshots IS
  'Resultado normalizado de cada sincronização (formato MetricSnapshot do front), para o painel cruzar com as atividades do Maestro.';
