-- Fase 4 da automação ClickSign: magic link + formulário de onboarding.
--
-- Quando a extração (fase 3) termina em `extracted`, nasce um link único de
-- formulário: o cliente recebe por e-mail uma URL /onboarding/<token> que abre
-- um form público pré-preenchido (campos por produto). Antes de mostrar
-- qualquer dado, a página exige o DESAFIO DO E-MAIL: digitar o e-mail do
-- contrato (5 erros → blocked). O token nunca é armazenado — só o sha256.
--
-- O envio pega carona no cron de 5 min da clicksign-extract-contract: a
-- própria função processa a fila `pending_send` no fim de cada run. O token é
-- gerado NO MOMENTO do envio (por isso token_hash é null em pending_send) —
-- reenvio/retry gera token novo e invalida o anterior.

-- 1. Links de formulário (1 por contrato) -------------------------------------
create table automations.onboarding_form_links (
  id uuid primary key default gen_random_uuid(),
  document_key text not null unique
    references automations.clicksign_contract_data(document_key),
  produto text not null,
  email_destino text not null,
  -- sha256 hex do token da URL. Null até o primeiro envio; regenerado a cada
  -- reenvio (o hash antigo morre junto com o link antigo).
  token_hash text unique,
  status text not null default 'pending_send'
    check (status in ('pending_send', 'sent', 'submitted', 'expired', 'blocked')),
  challenge_attempts integer not null default 0,
  send_attempts integer not null default 0,
  send_error text,
  -- Fase 5: provisionamento automático (usuário + empresa via register-company
  -- + entitlements do contrato) disparado pela submissão do form.
  -- created | email_failed | products_failed | failed.
  provision_status text,
  provision_error text,
  provisioned_user_id uuid,
  expires_at timestamptz,
  sent_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table automations.onboarding_form_links is
  'Magic links do formulário de onboarding pós-contrato ClickSign (fase 4). Token só em hash; desafio de e-mail com bloqueio em 5 erros.';

create index onboarding_form_links_status_idx
  on automations.onboarding_form_links (status);

-- Busca por e-mail (lower(): mesmo normalize do desafio). A partir do e-mail
-- chega-se ao contrato e aos dados do cliente pela cadeia de FKs:
-- onboarding_form_links.document_key → clicksign_contract_data (dados
-- extraídos) → clicksign_signed_contracts (PDF no storage).
create index onboarding_form_links_email_idx
  on automations.onboarding_form_links (lower(email_destino));

create index clicksign_contract_data_email_idx
  on automations.clicksign_contract_data (lower(representante_email));

alter table automations.onboarding_form_links enable row level security;
-- RLS sem policies: padrão do schema — acesso só via RPCs service_role.

-- 2. Respostas ----------------------------------------------------------------
-- jsonb: os forms têm 30–50 campos heterogêneos por produto; estruturar em
-- colunas fica para quando algo consumir esses dados (fase 5).
create table automations.onboarding_form_responses (
  document_key text primary key
    references automations.clicksign_contract_data(document_key),
  respostas jsonb not null,
  submitted_at timestamptz not null default now()
);

alter table automations.onboarding_form_responses enable row level security;

-- 3. Bucket para uploads do form (foto pessoal, logo da empresa) --------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'onboarding-uploads',
  'onboarding-uploads',
  false,
  10485760, -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
-- Sem policies em storage.objects: upload só via signed upload URL gerada pelo
-- service_role (onboarding-form-context) — o cliente anônimo não lista nem lê.

-- 4. RPCs (schema public; execução só service_role) ---------------------------

-- 4a. Criada pela extração quando o contrato vira `extracted`.
create function public.create_onboarding_form_link(
  p_document_key text,
  p_produto text,
  p_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into automations.onboarding_form_links (document_key, produto, email_destino)
  values (p_document_key, p_produto, p_email)
  on conflict (document_key) do nothing;
end;
$$;

-- 4b. Fila de envio (com o prefill do e-mail: primeiro nome + produto).
create function public.list_pending_onboarding_sends(p_limit integer default 5)
returns table (
  id uuid,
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
  select l.id, l.document_key, l.produto, l.email_destino,
         d.representante_nome, d.razao_social
  from automations.onboarding_form_links l
  join automations.clicksign_contract_data d on d.document_key = l.document_key
  where l.status = 'pending_send'
    and l.send_attempts < 5
  order by l.created_at
  limit p_limit;
$$;

-- 4c. E-mail enviado com sucesso: grava o hash do token novo e ativa o link.
create function public.mark_onboarding_link_sent(
  p_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update automations.onboarding_form_links
  set token_hash = p_token_hash,
      status = 'sent',
      sent_at = now(),
      expires_at = p_expires_at,
      send_error = null
  where id = p_id;
end;
$$;

-- 4d. Falha de envio: conta a tentativa (a fila re-tenta até 5x).
create function public.record_onboarding_send_failure(
  p_id uuid,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update automations.onboarding_form_links
  set send_attempts = send_attempts + 1,
      send_error = p_error
  where id = p_id;
end;
$$;

-- 4e. Desafio + contexto do form, atômico. Devolve jsonb com "status":
--   not_found | expired | blocked | submitted | challenge_failed | ok
-- Em "ok" vai o prefill (dados já extraídos do contrato). O e-mail é comparado
-- normalizado; erro incrementa challenge_attempts e bloqueia no 5º.
create function public.get_onboarding_form_context(
  p_token_hash text,
  p_email text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link automations.onboarding_form_links%rowtype;
  v_data automations.clicksign_contract_data%rowtype;
begin
  select * into v_link
  from automations.onboarding_form_links
  where token_hash = p_token_hash
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_link.status = 'blocked' then
    return jsonb_build_object('status', 'blocked');
  end if;
  if v_link.status = 'submitted' then
    return jsonb_build_object('status', 'submitted');
  end if;
  if v_link.status <> 'sent' then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_link.expires_at is not null and v_link.expires_at < now() then
    update automations.onboarding_form_links
    set status = 'expired' where id = v_link.id;
    return jsonb_build_object('status', 'expired');
  end if;

  if lower(trim(p_email)) is distinct from lower(trim(v_link.email_destino)) then
    update automations.onboarding_form_links
    set challenge_attempts = challenge_attempts + 1,
        status = case when challenge_attempts + 1 >= 5 then 'blocked' else status end
    where id = v_link.id;
    return jsonb_build_object(
      'status', 'challenge_failed',
      'blocked', v_link.challenge_attempts + 1 >= 5
    );
  end if;

  select * into v_data
  from automations.clicksign_contract_data
  where document_key = v_link.document_key;

  return jsonb_build_object(
    'status', 'ok',
    'document_key', v_link.document_key,
    'produto', v_link.produto,
    'prefill', jsonb_build_object(
      'nome', v_data.representante_nome,
      'email', v_data.representante_email,
      'whatsapp', v_data.representante_telefone,
      'empresa', v_data.razao_social,
      'cnpj', v_data.cnpj
    )
  );
end;
$$;

-- 4f. Submissão (uso único). Mesmos guards do contexto; grava as respostas e
-- mata o link. Os campos que vieram do contrato (nome, e-mail, whatsapp,
-- empresa, CNPJ) são SOBRESCRITOS com os valores extraídos — o form os mostra
-- travados, mas o bloqueio de verdade é este: request adulterado não muda o
-- que o contrato diz.
create function public.submit_onboarding_form(
  p_token_hash text,
  p_email text,
  p_respostas jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link automations.onboarding_form_links%rowtype;
  v_data automations.clicksign_contract_data%rowtype;
  v_respostas jsonb;
begin
  select * into v_link
  from automations.onboarding_form_links
  where token_hash = p_token_hash
  for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_link.status = 'blocked' then
    return jsonb_build_object('status', 'blocked');
  end if;
  if v_link.status = 'submitted' then
    return jsonb_build_object('status', 'submitted');
  end if;
  if v_link.status <> 'sent'
     or (v_link.expires_at is not null and v_link.expires_at < now()) then
    return jsonb_build_object('status', 'expired');
  end if;
  if lower(trim(p_email)) is distinct from lower(trim(v_link.email_destino)) then
    update automations.onboarding_form_links
    set challenge_attempts = challenge_attempts + 1,
        status = case when challenge_attempts + 1 >= 5 then 'blocked' else status end
    where id = v_link.id;
    return jsonb_build_object('status', 'challenge_failed');
  end if;

  select * into v_data
  from automations.clicksign_contract_data
  where document_key = v_link.document_key;

  v_respostas := p_respostas || jsonb_strip_nulls(jsonb_build_object(
    'nome_completo', v_data.representante_nome,
    'email', v_data.representante_email,
    'whatsapp', v_data.representante_telefone,
    'nome_empresa', v_data.razao_social,
    'cnpj', v_data.cnpj
  ));

  insert into automations.onboarding_form_responses (document_key, respostas)
  values (v_link.document_key, v_respostas)
  on conflict (document_key) do nothing;

  update automations.onboarding_form_links
  set status = 'submitted', submitted_at = now()
  where id = v_link.id;

  -- Devolve as respostas JÁ mescladas com o contrato: é a fonte autoritativa
  -- que o provisionamento (fase 5) usa — nunca o payload cru do cliente.
  return jsonb_build_object(
    'status', 'ok',
    'document_key', v_link.document_key,
    'produto', v_link.produto,
    'respostas', v_respostas
  );
end;
$$;

-- 4g. Desfecho do provisionamento automático (usuário+empresa) pós-submissão.
create function public.record_onboarding_provision(
  p_document_key text,
  p_status text,
  p_error text,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update automations.onboarding_form_links
  set provision_status = p_status,
      provision_error = p_error,
      provisioned_user_id = p_user_id
  where document_key = p_document_key;
end;
$$;

-- Grants: tudo só service_role.
revoke execute on function public.create_onboarding_form_link(text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_onboarding_form_link(text, text, text)
  to service_role;

revoke execute on function public.list_pending_onboarding_sends(integer)
  from public, anon, authenticated;
grant execute on function public.list_pending_onboarding_sends(integer)
  to service_role;

revoke execute on function public.mark_onboarding_link_sent(uuid, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.mark_onboarding_link_sent(uuid, text, timestamptz)
  to service_role;

revoke execute on function public.record_onboarding_send_failure(uuid, text)
  from public, anon, authenticated;
grant execute on function public.record_onboarding_send_failure(uuid, text)
  to service_role;

revoke execute on function public.get_onboarding_form_context(text, text)
  from public, anon, authenticated;
grant execute on function public.get_onboarding_form_context(text, text)
  to service_role;

revoke execute on function public.submit_onboarding_form(text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_onboarding_form(text, text, jsonb)
  to service_role;

revoke execute on function public.record_onboarding_provision(text, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.record_onboarding_provision(text, text, text, uuid)
  to service_role;
