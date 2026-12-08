-- Consultor: leitura (sem correção) das respostas do onboarding na aba
-- Onboarding do Hub.
--
-- Até aqui a aba era de admin e CS: `can_manage_onboarding_forms()` gateia
-- tanto a leitura (list_onboarding_form_submissions + imagens do bucket
-- `onboarding-uploads`) quanto a escrita (update_onboarding_form_respostas).
-- O consultor precisa VER o que o cliente respondeu no formulário pós-contrato,
-- mas NÃO corrige — mesmo desenho da aba Atividades (20260630120000).
--
-- Por isso o gate de LEITURA vira uma função própria, que soma o consultor ao
-- gate de gestão. A escrita continua em `can_manage_onboarding_forms()` e o
-- "Expirar link" segue só admin (expire_onboarding_form_link).

-- 1. Gate de leitura -----------------------------------------------------------
create or replace function public.can_view_onboarding_forms()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_manage_onboarding_forms()
      or public.has_role(auth.uid(), 'consultant'::public.app_role);
$$;

comment on function public.can_view_onboarding_forms() is
  'Leitura da aba Onboarding do Hub: admin e CS (que também corrigem) e consultor (só consulta).';

revoke execute on function public.can_view_onboarding_forms()
  from public, anon;
grant execute on function public.can_view_onboarding_forms()
  to authenticated, service_role;

-- 2. Listagem: mesmo corpo e retorno da 20260901250000, gate de leitura ---------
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
  updated_by_name text,
  data_contrato date,
  contrato_expira_em date
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_view_onboarding_forms() then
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
         p.full_name,
         d.data_contrato,
         -- Derivada, não persistida: corrigir data_contrato corrige a validade.
         (d.data_contrato + make_interval(months => d.vigencia_meses))::date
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

-- 3. Storage: foto pessoal / logo do formulário também para o consultor --------
-- Só SELECT (o mínimo para createSignedUrl); quem grava continua sendo o
-- formulário, via signed URL do service_role.
drop policy if exists "onboarding-uploads: staff read" on storage.objects;
create policy "onboarding-uploads: staff read"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'onboarding-uploads'
    and public.can_view_onboarding_forms()
  );
