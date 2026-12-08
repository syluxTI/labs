-- Endereço das edge functions num lugar só (migração Railway, fase 0).
--
-- Até aqui a URL do projeto Supabase estava escrita por extenso em dois tipos
-- de lugar:
--   • nos comandos dos jobs do pg_cron que chamam uma edge function por
--     net.http_post (8 jobs em produção);
--   • nos triggers que disparam uma edge function (core.kick_analise_imersao,
--     match.kick_new_company_alerts, match.kick_new_product_alerts).
-- Trocar o domínio das funções (fase 1) exigiria reescrever cada um.
--
-- Agora todos montam a URL com shared.url_da_funcao('<nome>'), que lê a base
-- do segredo `edge_functions_base_url` do vault. A troca de domínio passa a ser
-- UMA alteração, sem migração:
--
--   select vault.create_secret('https://<dominio>/functions/v1', 'edge_functions_base_url');
--   -- ou, se já existir:
--   select vault.update_secret(
--     (select id from vault.secrets where name = 'edge_functions_base_url'),
--     'https://<dominio>/functions/v1');
--
-- NADA MUDA EM PRODUÇÃO COM ESTA MIGRAÇÃO: sem o segredo, a função devolve
-- exatamente a URL de hoje (https://blrufsaciiefiujeeifn.supabase.co/functions/v1/<nome>).
-- Idempotente: reaplicar não altera nada (os jobs já reescritos não casam mais
-- com a URL literal e as funções são create or replace).

-- ── 1. A função ─────────────────────────────────────────────────────────────
-- SECURITY DEFINER para ler o vault; quem chama são o pg_cron (jobs do
-- postgres) e os triggers SECURITY DEFINER do postgres. Nenhum papel da API
-- precisa dela: anon, authenticated e service_role ficam sem EXECUTE.
-- Barra final na base é tolerada (rtrim), e base vazia cai no valor de hoje.
create or replace function shared.url_da_funcao(p_nome text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select rtrim(
           coalesce(
             (select nullif(btrim(s.decrypted_secret), '')
                from vault.decrypted_secrets s
               where s.name = 'edge_functions_base_url'
               limit 1),
             'https://blrufsaciiefiujeeifn.supabase.co/functions/v1'
           ),
           '/'
         ) || '/' || p_nome;
$$;

comment on function shared.url_da_funcao(text) is
  'URL da edge function p_nome: base do segredo edge_functions_base_url do vault (sem ele, https://blrufsaciiefiujeeifn.supabase.co/functions/v1) + / + p_nome. Usada pelos jobs do pg_cron e pelos triggers que chamam edge functions.';

revoke all on function shared.url_da_funcao(text) from public, anon, authenticated, service_role;
-- Explícito: os jobs rodam como postgres, e o postgres precisa do EXECUTE
-- mesmo que a migração rode com outro papel (dono diferente).
grant execute on function shared.url_da_funcao(text) to postgres;

-- ── 2. Jobs do pg_cron ──────────────────────────────────────────────────────
-- Reescreve NO LUGAR o comando de cada job vivo, trocando só o literal
-- 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/<nome>' por
-- shared.url_da_funcao('<nome>'). O resto do comando (cabeçalhos, corpo,
-- timeout) fica byte a byte igual.
--
-- Por que reescrever o comando vivo, e não repetir o texto aqui:
--   • o job academia-poll-meeting-transcripts já foi recriado por
--     20261125140000 (lê o segredo do vault a cada execução); repetir o comando
--     aqui duplicaria aquela migration e voltaria a divergir dela;
--   • clint-poll, core-poll e vanguard-poll foram criados direto em produção,
--     sem migração. Escrever um cron.schedule para eles CRIARIA esses jobs em
--     preview e no stack local, chamando as funções de produção a cada minuto.
--
-- cron.alter_job em vez de cron.schedule: muda só o comando e mantém jobid,
-- frequência, active, banco e dono. O job é achado pelo jobid lido aqui, sem
-- risco de cron.schedule criar um segundo job com o mesmo nome para outro dono.
-- A RLS de cron.job só mostra os jobs do papel atual (o postgres em produção).
--
-- Fora da lista e intocados: os jobs que só chamam funções SQL
-- (auto-schedule-kr-meetings, devolutiva-response-reminders,
-- health-score-daily-decay) e os temporários maestro-expira-<uuid>.
do $$
declare
  v_jobs constant text[] := array[
    'academia-poll-meeting-transcripts',
    'clicksign-extract-contract-5min',
    'clint-poll-every-3-min',
    'core-poll-meeting-transcripts',
    'gsengage-sync-every-min',
    'maestro-metrics-sync-weekly',
    'vanguard-chat-aviso-email-5min',
    'vanguard-poll-meeting-transcripts'
  ];
  v_job      record;
  v_comando  text;
  v_papel    oid;
  v_ausentes text[];
  v_sobra    text[];
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron ausente: nenhum job reescrito.';
    return;
  end if;

  for v_job in
    select j.jobid, j.jobname, j.username, j.command
      from cron.job j
     where j.jobname = any (v_jobs)
     order by j.jobname, j.jobid
  loop
    v_comando := regexp_replace(
      v_job.command,
      '''https://blrufsaciiefiujeeifn\.supabase\.co/functions/v1/([A-Za-z0-9_-]+)''',
      'shared.url_da_funcao(''\1'')',
      'g'
    );

    if v_comando is distinct from v_job.command then
      -- O job roda como o dono dele. Se esse papel não puder chamar a função,
      -- o comando novo daria permission denied a cada execução: o job fica
      -- como está (URL por extenso) e só avisa.
      select r.oid into v_papel from pg_roles r where r.rolname = v_job.username;
      if v_papel is null
         or not has_schema_privilege(v_papel, 'shared', 'USAGE')
         or not has_function_privilege(v_papel, 'shared.url_da_funcao(text)', 'EXECUTE') then
        raise notice 'Job % roda como %, sem acesso a shared.url_da_funcao: mantido com a URL por extenso.',
          v_job.jobname, v_job.username;
        continue;
      end if;

      perform cron.alter_job(v_job.jobid, command := v_comando);
      raise notice 'Job % reescrito com shared.url_da_funcao.', v_job.jobname;
    end if;
  end loop;

  -- Em preview e no stack local vários desses jobs não existem: só avisa.
  select array_agg(n order by n) into v_ausentes
    from unnest(v_jobs) n
   where not exists (select 1 from cron.job j where j.jobname = n);
  if v_ausentes is not null then
    raise notice 'Jobs não encontrados (nada a reescrever): %', v_ausentes;
  end if;

  -- Algum job fora da lista ainda com a URL por extenso? Não mexe, só avisa.
  select array_agg(j.jobname order by j.jobname) into v_sobra
    from cron.job j
   where j.command like '%blrufsaciiefiujeeifn.supabase.co/functions/v1/%';
  if v_sobra is not null then
    raise notice 'Jobs que continuam com a URL por extenso: %', v_sobra;
  end if;
end;
$$;

-- ── 3. Triggers que chamam edge functions ───────────────────────────────────
-- Mesmas definições de 20260804190000, 20261023150000 e 20261028140000 (as
-- últimas de cada uma; o diff produção x repo não mostra diferença nelas),
-- trocando só a URL. create or replace preserva dono, grants, comentário e os
-- triggers que apontam para elas.

-- 20260804190000_core_auto_analise_imersao.sql
create or replace function core.kick_analise_imersao()
returns trigger
language plpgsql
security definer
set search_path to 'core', 'public', 'pg_temp'
as $$
declare
  v_secret text;
begin
  -- Só na transição que SAI da imersão.
  if old.current_fase is distinct from 'imersao'
     or new.current_fase is not distinct from old.current_fase
     or new.current_fase = 'imersao' then
    return new;
  end if;

  begin
    select decrypted_secret into v_secret
      from vault.decrypted_secrets
     where name = 'core_poll_cron_secret';

    if v_secret is null then
      raise warning 'kick_analise_imersao: cron secret ausente, análise não disparada (cycle %)', new.id;
      return new;
    end if;

    perform net.http_post(
      url := shared.url_da_funcao('core-analyze-imersao'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_secret
      ),
      body := jsonb_build_object('cycle_id', new.id),
      timeout_milliseconds := 120000
    );
  exception when others then
    raise warning 'kick_analise_imersao falhou (cycle %): %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

-- 20261023150000_match_setores_interesses_avisos.sql
-- O secret `match_alerts_function_url` (stack local) continua tendo prioridade.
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
      url := coalesce(v_url, shared.url_da_funcao('match-interest-alerts')),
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

-- 20261028140000_match_interesse_produtos.sql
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
      url := coalesce(v_url, shared.url_da_funcao('match-interest-alerts')),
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

-- Os três triggers rodam como o dono da função (SECURITY DEFINER) e engolem
-- qualquer erro como WARNING: se o dono não puder chamar shared.url_da_funcao,
-- as análises e os avisos parariam em silêncio. Melhor a migração falhar aqui,
-- sem mudar nada, do que isso.
do $$
declare
  v_fn   regprocedure;
  v_dono oid;
begin
  foreach v_fn in array array[
    'core.kick_analise_imersao()'::regprocedure,
    'match.kick_new_company_alerts()'::regprocedure,
    'match.kick_new_product_alerts()'::regprocedure
  ] loop
    select p.proowner into v_dono from pg_proc p where p.oid = v_fn;
    if not (has_schema_privilege(v_dono, 'shared', 'USAGE')
            and has_function_privilege(v_dono, 'shared.url_da_funcao(text)', 'EXECUTE')) then
      raise exception '% roda como %, que não pode executar shared.url_da_funcao',
        v_fn, v_dono::regrole;
    end if;
  end loop;
end;
$$;
