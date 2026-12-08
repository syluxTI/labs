-- Aba "Onboarding" do Hub (/hub#onboarding): admin e CS leem — e corrigem —
-- as respostas do formulário pós-contrato ClickSign (fase 4).
--
-- As tabelas de `automations` têm RLS ligado SEM policies (acesso só por RPC
-- SECURITY DEFINER / service_role). Esta migração mantém a postura: em vez de
-- abrir as tabelas, expõe duas RPCs `public.*` com gate de papel embutido —
-- leitura (list) e escrita (update) — executáveis por `authenticated`.
--
-- Quem edita fica registrado: onboarding_form_responses ganha updated_at /
-- updated_by. O histórico anterior NÃO é versionado (a correção sobrescreve) —
-- se um dia precisar de auditoria por campo, é uma tabela de log à parte.

-- 1. Auditoria da edição ------------------------------------------------------
alter table automations.onboarding_form_responses
  add column if not exists updated_at timestamptz,
  add column if not exists updated_by uuid;

comment on column automations.onboarding_form_responses.updated_by is
  'Staff (admin/CS) que corrigiu as respostas pelo Hub. Null = nunca editado — o jsonb é o que o cliente enviou.';

-- 2. Gate de papel ------------------------------------------------------------
-- Admin e CS, e só. `has_role` mapeia director → admin (shared.app_role_v2 não
-- tem director), então diretor entra pelo mesmo ramo do admin.
create or replace function public.can_manage_onboarding_forms()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role(auth.uid(), 'admin'::public.app_role)
      or public.has_role(auth.uid(), 'cs'::public.app_role);
$$;

comment on function public.can_manage_onboarding_forms() is
  'Gate da aba Onboarding do Hub: só admin e CS leem/editam as respostas do formulário pós-contrato.';

revoke execute on function public.can_manage_onboarding_forms()
  from public, anon;
grant execute on function public.can_manage_onboarding_forms()
  to authenticated, service_role;

-- 3. Leitura: 1 linha por link de formulário ----------------------------------
-- LEFT JOIN nas respostas de propósito: a lista mostra também quem ainda não
-- respondeu (status do link + provisionamento), que é metade do valor da aba.
create or replace function public.list_onboarding_form_submissions()
returns table (
  document_key text,
  produto text,
  email_destino text,
  representante_nome text,
  representante_email text,
  razao_social text,
  cnpj text,
  link_status text,
  sent_at timestamptz,
  submitted_at timestamptz,
  provision_status text,
  provision_error text,
  provisioned_user_id uuid,
  respostas jsonb,
  updated_at timestamptz,
  updated_by_name text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_onboarding_forms() then
    raise exception 'Sem permissão para ver as respostas do onboarding.'
      using errcode = '42501';
  end if;

  return query
  select l.document_key,
         l.produto,
         l.email_destino,
         d.representante_nome,
         d.representante_email,
         d.razao_social,
         d.cnpj,
         l.status,
         l.sent_at,
         r.submitted_at,
         l.provision_status,
         l.provision_error,
         l.provisioned_user_id,
         r.respostas,
         r.updated_at,
         p.full_name
  from automations.onboarding_form_links l
  join automations.clicksign_contract_data d
    on d.document_key = l.document_key
  left join automations.onboarding_form_responses r
    on r.document_key = l.document_key
  left join shared.profiles p
    on p.id = r.updated_by
  order by coalesce(r.submitted_at, l.sent_at, l.created_at) desc;
end;
$$;

revoke execute on function public.list_onboarding_form_submissions()
  from public, anon;
grant execute on function public.list_onboarding_form_submissions()
  to authenticated, service_role;

-- 4. Escrita: correção das respostas ------------------------------------------
-- Substitui o jsonb inteiro (o Hub manda o objeto completo, já normalizado
-- pelas mesmas funções do formulário público). Só linhas que existem: não
-- inventa resposta para quem não respondeu.
create or replace function public.update_onboarding_form_respostas(
  p_document_key text,
  p_respostas jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated_at timestamptz;
begin
  if not public.can_manage_onboarding_forms() then
    raise exception 'Sem permissão para editar as respostas do onboarding.'
      using errcode = '42501';
  end if;

  if p_respostas is null or jsonb_typeof(p_respostas) <> 'object' then
    raise exception 'respostas precisa ser um objeto JSON.'
      using errcode = '22023';
  end if;

  update automations.onboarding_form_responses
  set respostas = p_respostas,
      updated_at = now(),
      updated_by = auth.uid()
  where document_key = p_document_key
  returning updated_at into v_updated_at;

  if v_updated_at is null then
    raise exception 'Não há respostas registradas para este contrato.'
      using errcode = 'P0002';
  end if;

  return jsonb_build_object('status', 'ok', 'updated_at', v_updated_at);
end;
$$;

revoke execute on function public.update_onboarding_form_respostas(text, jsonb)
  from public, anon;
grant execute on function public.update_onboarding_form_respostas(text, jsonb)
  to authenticated, service_role;

-- 5. Storage: foto pessoal / logo enviadas no formulário ----------------------
-- O bucket `onboarding-uploads` nasceu sem policies (upload só por signed URL
-- do service_role). Para o Hub mostrar a imagem, admin/CS precisam de SELECT —
-- é o mínimo para `createSignedUrl` funcionar com o token do próprio usuário.
-- Continua sem INSERT/UPDATE/DELETE por aqui: quem grava é o formulário.
drop policy if exists "onboarding-uploads: staff read" on storage.objects;
create policy "onboarding-uploads: staff read"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'onboarding-uploads'
    and public.can_manage_onboarding_forms()
  );
