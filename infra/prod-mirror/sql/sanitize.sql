-- Roda no ESPELHO depois do restore. Garante que ele nunca aja sobre a
-- produção nem sobre clientes reais:
--   1. desliga os cron jobs (vêm no dump e chamam funções de prod por URL);
--   2. esvazia a fila do pg_net (requisições HTTP pendentes);
--   3. desliga triggers que fazem HTTP (pg_net / database webhooks) ou citam
--      o host da produção — ficam listados em mirror_meta.disabled_triggers;
--   4. derruba sessões/refresh tokens copiados de prod (os usuários entram de
--      novo no espelho com a própria senha).
-- Segredos do Vault não vêm no dump, então as chamadas autenticadas por eles
-- já ficam sem credencial. O mirror.sh ainda bloqueia o DNS do host de prod
-- dentro dos containers (defesa em profundidade).
\set ON_ERROR_STOP on

CREATE SCHEMA IF NOT EXISTS mirror_meta;

CREATE TABLE IF NOT EXISTS mirror_meta.disabled_triggers (
  table_schema text,
  table_name   text,
  trigger_name text,
  function     text,
  disabled_at  timestamptz DEFAULT now()
);

-- 1. Cron
DO $$
BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid) FROM cron.job;
  END IF;
END $$;

-- 2. Fila do pg_net
DO $$
BEGIN
  IF to_regclass('net.http_request_queue') IS NOT NULL THEN
    DELETE FROM net.http_request_queue;
  END IF;
END $$;

-- 3. Triggers que saem para a rede
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT n.nspname AS sch, c.relname AS tbl, t.tgname AS trg,
           pn.nspname || '.' || p.proname AS fn
    FROM pg_trigger t
    JOIN pg_class c      ON c.oid = t.tgrelid
    JOIN pg_namespace n  ON n.oid = c.relnamespace
    JOIN pg_proc p       ON p.oid = t.tgfoid
    JOIN pg_namespace pn ON pn.oid = p.pronamespace
    WHERE NOT t.tgisinternal
      AND t.tgenabled <> 'D'
      AND (
        (pn.nspname = 'supabase_functions' AND p.proname = 'http_request')
        OR p.prosrc ~* '(net\.http_|supabase_functions\.http_request|blrufsaciiefiujeeifn)'
      )
  LOOP
    EXECUTE format('ALTER TABLE %I.%I DISABLE TRIGGER %I', r.sch, r.tbl, r.trg);
    INSERT INTO mirror_meta.disabled_triggers (table_schema, table_name, trigger_name, function)
    VALUES (r.sch, r.tbl, r.trg, r.fn);
  END LOOP;
END $$;

-- 4. Sessões de prod
DELETE FROM auth.refresh_tokens;
DELETE FROM auth.sessions;

CREATE TABLE IF NOT EXISTS mirror_meta.info (
  key   text PRIMARY KEY,
  value text
);
INSERT INTO mirror_meta.info VALUES ('sanitized_at', now()::text)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

SELECT 'triggers desligados: ' || count(*) FROM mirror_meta.disabled_triggers;
