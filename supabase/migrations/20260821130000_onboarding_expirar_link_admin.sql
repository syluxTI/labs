-- Aba "Onboarding" do Hub: admin pode EXPIRAR o link do formulário
-- pós-contrato ClickSign antes da hora.
--
-- Motivo: o link nasce com validade longa e vai por e-mail. Quando ele vaza
-- (encaminhado para a pessoa errada, contrato cancelado, e-mail de destino
-- trocado), hoje não há como cortar o acesso — o formulário continua de pé
-- até `expires_at`. Esta migração expõe uma RPC que mata o link na hora.
--
-- Só admin: CS lê e corrige respostas (can_manage_onboarding_forms), mas
-- invalidar o acesso do cliente é ação de administrador.

-- 1. Gate ---------------------------------------------------------------------
-- `has_role` mapeia director → admin (shared.app_role_v2 não tem director),
-- então diretor entra pelo mesmo ramo do admin — igual ao resto do Hub.
create or replace function public.can_expire_onboarding_forms()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role(auth.uid(), 'admin'::public.app_role);
$$;

comment on function public.can_expire_onboarding_forms() is
  'Gate do "Expirar link" da aba Onboarding do Hub: só admin invalida o magic link do formulário pós-contrato.';

revoke execute on function public.can_expire_onboarding_forms()
  from public, anon;
grant execute on function public.can_expire_onboarding_forms()
  to authenticated, service_role;

-- 2. Expirar ------------------------------------------------------------------
-- Vale tanto para `sent` (link já na mão do cliente) quanto para
-- `pending_send` (ainda na fila do cron — expirado sai da fila, porque
-- list_pending_onboarding_sends só olha status = 'pending_send').
--
-- O token_hash é PRESERVADO de propósito: com ele o formulário reconhece o
-- link e mostra "link expirado" em vez de "link inválido". Quem barra é o
-- status, não o sumiço do hash.
create or replace function public.expire_onboarding_form_link(
  p_document_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link automations.onboarding_form_links%rowtype;
begin
  if not public.can_expire_onboarding_forms() then
    raise exception 'Sem permissão para expirar links de onboarding.'
      using errcode = '42501';
  end if;

  select * into v_link
  from automations.onboarding_form_links
  where document_key = p_document_key
  for update;

  if not found then
    raise exception 'Link de onboarding não encontrado para este contrato.'
      using errcode = 'P0002';
  end if;

  if v_link.status = 'submitted' then
    raise exception 'O cliente já respondeu ao formulário — não há link para expirar.'
      using errcode = '22023';
  end if;

  -- Idempotente: expirar de novo (ou um link já bloqueado) não é erro.
  if v_link.status in ('expired', 'blocked') then
    return jsonb_build_object('status', v_link.status, 'changed', false);
  end if;

  update automations.onboarding_form_links
  set status = 'expired',
      expires_at = now()
  where id = v_link.id;

  return jsonb_build_object('status', 'expired', 'changed', true);
end;
$$;

comment on function public.expire_onboarding_form_link(text) is
  'Invalida na hora o magic link do formulário de onboarding (status = expired). Admin apenas; não desfaz submissão já feita.';

revoke execute on function public.expire_onboarding_form_link(text)
  from public, anon;
grant execute on function public.expire_onboarding_form_link(text)
  to authenticated, service_role;

-- 3. O formulário público precisa dizer "expirado", não "não encontrado" ------
-- Antes, `expired` só existia como efeito colateral do próprio contexto (que
-- já devolvia 'expired' naquela chamada) e a visita seguinte caía no ramo
-- `status <> 'sent'` → not_found. Com a expiração manual isso vira o caso
-- comum, então os dois guards passam a tratar `expired` explicitamente.
create or replace function public.get_onboarding_form_context(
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
  if v_link.status = 'expired' then
    return jsonb_build_object('status', 'expired');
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

create or replace function public.submit_onboarding_form(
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
  -- `expired` (manual ou por prazo) e qualquer status que não seja 'sent'
  -- barram a submissão: a resposta não entra depois que o link morreu.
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

  return jsonb_build_object(
    'status', 'ok',
    'document_key', v_link.document_key,
    'produto', v_link.produto,
    'respostas', v_respostas
  );
end;
$$;
