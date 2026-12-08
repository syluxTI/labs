-- Análise da Imersão gerada AUTOMATICAMENTE quando a fase avança.
--
-- Hoje as matrizes de Coerência/Validação só nascem quando o consultor clica
-- "Gerar análise" na tela concluída — e até lá o cliente vê o placeholder
-- "ainda não foi gerada". O avanço de fase acontece dentro do Postgres
-- (core.advance_fase_if_complete, chamado por triggers de validação de
-- documento), então o gancho certo é um trigger: quando core.cycles.current_fase
-- sai de 'imersao', dispara core-analyze-imersao via net.http_post com o
-- cron secret do vault — o MESMO padrão dos jobs de pg_cron do projeto.
--
-- Regras de segurança do gancho:
--   • SECURITY DEFINER para ler vault.decrypted_secrets (como o pg_cron faz).
--   • NUNCA quebra o avanço de fase: qualquer erro (vault vazio no stack
--     local, net indisponível) é engolido com WARNING.
--   • Fire-and-forget: o botão "Regerar análise" continua existindo como
--     fallback/refresh manual.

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
      url := 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/core-analyze-imersao',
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

comment on function core.kick_analise_imersao() is
  'Dispara core-analyze-imersao (matrizes de Coerência/Validação) quando o ciclo sai da fase imersao. Fire-and-forget; erros nunca bloqueiam o avanço.';

drop trigger if exists trg_kick_analise_imersao on core.cycles;
create trigger trg_kick_analise_imersao
  after update of current_fase on core.cycles
  for each row
  execute function core.kick_analise_imersao();
