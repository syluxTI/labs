alter table academia.meetings
  add column if not exists lembrete_24h_enviado_em timestamptz;

comment on column academia.meetings.lembrete_24h_enviado_em is
  'Quando o e-mail de lembrete de 24h foi enviado ao consultor (academia-lembrete-reuniao). Null = ainda não enviado; a função reserva a linha gravando aqui antes de enviar e volta para null se nenhum envio der certo.';

create index if not exists meetings_lembrete_pendente_idx
  on academia.meetings (session_date, start_time)
  where lembrete_24h_enviado_em is null
    and status in ('scheduled', 'confirmed');

do $$
declare
  v_url text;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron ausente: job academia-lembrete-reuniao NÃO agendado.';
    return;
  end if;

  if not exists (
    select 1 from vault.decrypted_secrets where name = 'academia_lembrete_cron_secret'
  ) then
    raise notice 'Secret academia_lembrete_cron_secret ausente: job NÃO agendado. Crie no vault, grave o mesmo valor em ACADEMIA_LEMBRETE_CRON_SECRET e reaplique.';
    return;
  end if;

  v_url := case
    when to_regprocedure('shared.url_da_funcao(text)') is not null
      then 'shared.url_da_funcao(''academia-lembrete-reuniao'')'
    else quote_literal(
      'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/academia-lembrete-reuniao'
    )
  end;

  perform cron.schedule(
    'academia-lembrete-reuniao-30min',
    '*/30 * * * *',
    format($cron$
      select net.http_post(
        url := %s,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'academia_lembrete_cron_secret'
            limit 1
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 120000
      );
    $cron$, v_url)
  );
end $$;
