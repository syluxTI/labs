-- Notificações internas de ação do cliente no onboarding pós-contrato.
--
-- O time (lista fixa no edge function _shared/onboarding-staff-notification.ts)
-- recebe um e-mail quando o cliente:
--   1. visualiza o e-mail com o link do formulário (pixel de rastreio servido
--      pela função onboarding-track, embutido no e-mail da fase 4);
--   2. preenche o formulário de onboarding (hook no onboarding-form-submit);
--   3. entra na plataforma pela PRIMEIRA vez (trigger em auth.users quando
--      last_sign_in_at sai de null, restrito a usuários provisionados pelo
--      onboarding — provisioned_user_id).
--
-- Todos os eventos entram na fila `automations.onboarding_notifications`
-- (dedupe: 1 notificação por evento por link) e o e-mail sai no cron de 5 min
-- da clicksign-extract-contract, que já processa as demais filas. Falha de
-- envio re-tenta até 5x e então vira `failed` (visível via SQL).

-- 1. Fila ---------------------------------------------------------------------
create table automations.onboarding_notifications (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references automations.onboarding_form_links(id),
  event_type text not null
    check (event_type in ('email_visualizado', 'form_preenchido', 'primeiro_login')),
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed')),
  attempts integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (link_id, event_type)
);

comment on table automations.onboarding_notifications is
  'Fila de e-mails internos de ação do cliente no onboarding (visualizou e-mail / preencheu form / primeiro login). 1 por evento por link; enviados pelo cron da clicksign-extract-contract.';

create index onboarding_notifications_status_idx
  on automations.onboarding_notifications (status);

alter table automations.onboarding_notifications enable row level security;
-- RLS sem policies: padrão do schema — acesso só via RPCs service_role.

-- 2. RPC: enfileirar evento ---------------------------------------------------
-- Chamada pelo pixel (onboarding-track, identifica pelo link_id da URL) e pelo
-- submit (onboarding-form-submit, identifica pelo document_key). Link
-- inexistente devolve false sem erro — o pixel recebe UUIDs chutados de fora.
-- on conflict do nothing: reabrir o e-mail N vezes gera 1 notificação só.
create function public.enqueue_onboarding_notification(
  p_event_type text,
  p_link_id uuid default null,
  p_document_key text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link_id uuid;
  v_inserted boolean;
begin
  if p_event_type not in ('email_visualizado', 'form_preenchido', 'primeiro_login') then
    raise exception 'invalid onboarding notification event: %', p_event_type;
  end if;

  select id into v_link_id
  from automations.onboarding_form_links
  where id = p_link_id
     or (p_link_id is null and document_key = p_document_key);

  if v_link_id is null then
    return false;
  end if;

  insert into automations.onboarding_notifications (link_id, event_type)
  values (v_link_id, p_event_type)
  on conflict (link_id, event_type) do nothing
  returning true into v_inserted;

  return coalesce(v_inserted, false);
end;
$$;

revoke execute on function public.enqueue_onboarding_notification(text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.enqueue_onboarding_notification(text, uuid, text)
  to service_role;

-- 3. RPC: fila de envio com o contexto do e-mail ------------------------------
create function public.list_pending_onboarding_notifications(
  p_limit integer default 10
)
returns table (
  id uuid,
  event_type text,
  event_at timestamptz,
  attempts integer,
  document_key text,
  produto text,
  email_destino text,
  representante_nome text,
  razao_social text
)
language sql
security definer
set search_path = ''
as $$
  select n.id, n.event_type, n.created_at as event_at, n.attempts,
         l.document_key, l.produto, l.email_destino,
         d.representante_nome, d.razao_social
  from automations.onboarding_notifications n
  join automations.onboarding_form_links l on l.id = n.link_id
  join automations.clicksign_contract_data d on d.document_key = l.document_key
  where n.status = 'pending'
    and n.attempts < 5
  order by n.created_at
  limit p_limit;
$$;

revoke execute on function public.list_pending_onboarding_notifications(integer)
  from public, anon, authenticated;
grant execute on function public.list_pending_onboarding_notifications(integer)
  to service_role;

-- 4. RPC: desfecho do envio ---------------------------------------------------
create function public.mark_onboarding_notification_result(
  p_id uuid,
  p_ok boolean,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_ok then
    update automations.onboarding_notifications
    set status = 'sent', sent_at = now(), error = null
    where id = p_id;
  else
    update automations.onboarding_notifications
    set attempts = attempts + 1,
        error = p_error,
        status = case when attempts + 1 >= 5 then 'failed' else 'pending' end
    where id = p_id;
  end if;
end;
$$;

revoke execute on function public.mark_onboarding_notification_result(uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.mark_onboarding_notification_result(uuid, boolean, text)
  to service_role;

-- 5. Trigger: primeiro login do usuário provisionado --------------------------
-- last_sign_in_at sai de null exatamente uma vez, no primeiro login. Restrito
-- a usuários criados pelo provisionamento do onboarding (provisioned_user_id).
-- NUNCA pode derrubar um login: qualquer erro é engolido.
create function automations.notify_onboarding_first_login()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into automations.onboarding_notifications (link_id, event_type)
  select l.id, 'primeiro_login'
  from automations.onboarding_form_links l
  where l.provisioned_user_id = new.id
  on conflict (link_id, event_type) do nothing;
  return new;
exception when others then
  return new;
end;
$$;

create trigger onboarding_first_login_notify
after update of last_sign_in_at on auth.users
for each row
when (old.last_sign_in_at is null and new.last_sign_in_at is not null)
execute function automations.notify_onboarding_first_login();
