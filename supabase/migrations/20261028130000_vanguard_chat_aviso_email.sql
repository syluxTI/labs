-- Chat do Vanguard: aviso por e-mail de mensagem não lida.
--
-- Todos os avisos de mensagem nova do Vanguard (toast, som, notificação do
-- navegador, "(N)" na aba, ponto vermelho) rodam DENTRO do navegador: só
-- funcionam com o Portal do Consultor aberto. O cliente não tem aviso nenhum
-- fora da plataforma. Medido nos 60 dias até 16/10/2026: a 1ª resposta da
-- equipe a uma mensagem de cliente levava 25 h na mediana (p90 ≈ 10 dias, 8 sem
-- resposta) e 37% das mensagens da equipe nunca foram lidas pelo cliente.
--
-- Regra: mensagem do Vanguard que continua NÃO LIDA 15 min depois de enviada
-- gera um e-mail para o outro lado — cliente → equipe da empresa, equipe →
-- usuários da empresa. A edge function `vanguard-chat-email-notify` roda a cada
-- 5 min (cron abaixo), reserva o lote, junta por conversa e envia UM e-mail por
-- conversa e direção. Ler a mensagem antes dos 15 min cancela o aviso
-- (is_read = true tira a linha da fila).

-- 1. Marca de "já avisado" ----------------------------------------------------
-- Gravada no momento da reserva do lote; a function devolve a NULL se o envio
-- falhar, para o próximo ciclo tentar de novo.
alter table public.chat_messages
  add column if not exists email_notified_at timestamptz;

comment on column public.chat_messages.email_notified_at is
  'Vanguard: quando o aviso por e-mail de mensagem não lida foi enviado (vanguard-chat-email-notify). NULL = ainda não avisada.';

-- 2. Índice da fila --------------------------------------------------------------
create index if not exists chat_messages_vanguard_aviso_email_idx
  on public.chat_messages (created_at)
  where product = 'vanguard'
    and is_read = false
    and email_notified_at is null
    and deleted_at is null;

-- 3. Reserva do lote -------------------------------------------------------------
-- Pendente = Vanguard, não lida, não apagada, ainda não avisada, enviada entre
-- p_max_age e p_min_age atrás, e sem e-mail para a mesma conversa e direção nos
-- últimos p_cooldown (uma troca ao vivo não vira uma rajada de e-mails: o que
-- chegar no meio entra no próximo aviso).
--
-- O teto de p_max_age (24 h) é o que impede o primeiro ciclo de mandar e-mail
-- sobre o histórico inteiro de mensagens não lidas.
--
-- p_dry_run = true devolve o mesmo lote SEM marcar — é o que a function usa no
-- modo de conferência.
create or replace function public.claim_vanguard_chat_email_batch(
  p_dry_run boolean default false,
  p_min_age interval default interval '15 minutes',
  p_max_age interval default interval '24 hours',
  p_cooldown interval default interval '1 hour'
)
returns table (
  message_id uuid,
  company_id uuid,
  sender_type text,
  sender_id uuid,
  content text,
  attachment_type text,
  attachment_path text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with pendentes as (
    select m.id, m.company_id, m.sender_type, m.sender_id, m.content,
           m.attachment_type, m.attachment_path, m.created_at
      from public.chat_messages m
     where m.product = 'vanguard'
       and m.is_read = false
       and m.email_notified_at is null
       and m.deleted_at is null
       and m.sender_type in ('client', 'staff')
       and m.created_at <= now() - p_min_age
       and m.created_at > now() - p_max_age
       and not exists (
         select 1
           from public.chat_messages r
          where r.product = 'vanguard'
            and r.company_id = m.company_id
            and r.sender_type = m.sender_type
            and r.email_notified_at > now() - p_cooldown
       )
       for update of m skip locked
  ),
  marcadas as (
    update public.chat_messages c
       set email_notified_at = now()
      from pendentes p
     where c.id = p.id
       and not p_dry_run
    returning c.id
  )
  select p.id, p.company_id, p.sender_type, p.sender_id, p.content,
         p.attachment_type, p.attachment_path, p.created_at
    from pendentes p
   order by p.company_id, p.sender_type, p.created_at;
end;
$$;

comment on function public.claim_vanguard_chat_email_batch(boolean, interval, interval, interval) is
  'Vanguard: reserva (marca email_notified_at) as mensagens não lidas há mais de 15 min que ainda não geraram aviso por e-mail. p_dry_run só lista.';

revoke execute on function public.claim_vanguard_chat_email_batch(boolean, interval, interval, interval)
  from public, anon, authenticated;
grant execute on function public.claim_vanguard_chat_email_batch(boolean, interval, interval, interval)
  to service_role;

-- 4. Destinatários ---------------------------------------------------------------
-- p_para = 'cliente': usuários vinculados à empresa (shared.users_companies),
--   desde que a EMPRESA tenha o Vanguard ativo e o usuário não seja da equipe
--   interna — quem perdeu o acesso não consegue abrir o chat.
-- p_para = 'equipe': os mesmos que já recebem o aviso dentro da plataforma
--   (VanguardIncomingMessageToaster) — membros da equipe da empresa e
--   participantes marcados na conversa — com papel consultor ou CS, os dois que
--   têm o Inbox do Vanguard (o link do e-mail abre lá).
create or replace function public.vanguard_chat_email_destinatarios(
  p_company_id uuid,
  p_para text
)
returns table (user_id uuid, email text, nome text)
language sql
stable
security definer
set search_path = ''
as $$
  with ids as (
    select uc.user_id
      from shared.users_companies uc
     where p_para = 'cliente'
       and uc.company_id = p_company_id
       and not public.is_internal_staff(uc.user_id)
       and exists (
         select 1
           from shared.company_entitlements ce
          where ce.company_id = p_company_id
            and ce.product = 'vanguard'::public.product_name
            and ce.status in ('active', 'trialing')
       )
    union
    select t.user_id
      from public.company_team_members t
     where p_para = 'equipe'
       and t.company_id = p_company_id
       and (public.has_role(t.user_id, 'consultant'::public.app_role)
            or public.has_role(t.user_id, 'cs'::public.app_role))
    union
    select cp.user_id
      from public.chat_participants cp
     where p_para = 'equipe'
       and cp.company_id = p_company_id
       and cp.product = 'vanguard'
       and cp.left_at is null
       and (public.has_role(cp.user_id, 'consultant'::public.app_role)
            or public.has_role(cp.user_id, 'cs'::public.app_role))
  )
  select u.id,
         u.email::text,
         coalesce(nullif(trim(p.full_name), ''), split_part(u.email::text, '@', 1))
    from ids
    join auth.users u on u.id = ids.user_id
    left join shared.profiles p on p.id = u.id
   where u.email is not null
     and u.deleted_at is null
     and (u.banned_until is null or u.banned_until < now());
$$;

comment on function public.vanguard_chat_email_destinatarios(uuid, text) is
  'Vanguard: quem recebe o aviso por e-mail de mensagem não lida — ''cliente'' (usuários da empresa) ou ''equipe'' (time da empresa).';

revoke execute on function public.vanguard_chat_email_destinatarios(uuid, text)
  from public, anon, authenticated;
grant execute on function public.vanguard_chat_email_destinatarios(uuid, text)
  to service_role;

-- 5. pg_cron: a cada 5 min (mesmo padrão do clicksign-extract-contract) -------
-- O secret fica no vault (`vanguard_chat_email_cron_secret`) e, com o mesmo
-- valor, no env da function (VANGUARD_CHAT_EMAIL_CRON_SECRET). Sem ele a
-- function recusa a chamada — o job roda, mas não envia nada.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'vanguard-chat-aviso-email-5min') then
    perform cron.unschedule('vanguard-chat-aviso-email-5min');
  end if;

  perform cron.schedule(
    'vanguard-chat-aviso-email-5min',
    '*/5 * * * *',
    $cron$
      select net.http_post(
        url := 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/vanguard-chat-email-notify',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || coalesce(
            (select decrypted_secret from vault.decrypted_secrets
             where name = 'vanguard_chat_email_cron_secret' limit 1),
            ''
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      );
    $cron$
  );
end$$;
