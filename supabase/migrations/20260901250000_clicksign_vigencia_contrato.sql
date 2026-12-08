-- TI-505: validade do contrato na aba Onboarding do Hub (/hub#onboarding).
--
-- Os dois templates (IRON e Vanguard) trazem uma cláusula de vigência/acesso
-- ("será de 12 meses, a contar da cessão" / "pelo prazo de 12 (doze) meses").
-- O extractor (regex-v2) passa a capturá-la como vigencia_meses — best-effort,
-- como os demais campos de pagamento/data: âncora que não casa fica null e
-- NÃO derruba o status da extração.
--
-- A expiração NÃO é persistida: é derivada (data_contrato + vigencia_meses)
-- na RPC de listagem, para acompanhar automaticamente uma eventual correção
-- de data_contrato.
--
-- Backfill dos contratos já extraídos: NÃO re-enfileira a extração — re-rodar
-- a fase 3 em linha antiga reavaliaria o gate de assinatura (20260820120000)
-- e derrubaria para `failed` documentos extraídos antes do gate existir (a
-- maioria não tem evento `sign` que bata com o representante). O backfill lê
-- os PDFs do bucket fora do banco e faz UPDATE só de vigencia_meses:
-- scripts/backfill-vigencia-contratos.sh.

-- 1. Coluna nova --------------------------------------------------------------
alter table automations.clicksign_contract_data
  add column vigencia_meses integer;

comment on column automations.clicksign_contract_data.vigencia_meses is
  'Prazo de vigência/acesso extraído do PDF (12 nos templates atuais). Best-effort: null quando a âncora não casa. Expiração do contrato = data_contrato + vigencia_meses (derivada nas RPCs, não persistida).';

-- 2. RPC de gravação com a assinatura nova ------------------------------------
-- A assinatura mudou (1 parâmetro a mais), então é drop + create — create or
-- replace criaria um overload e o PostgREST reclamaria de ambiguidade.
drop function public.record_contract_extraction(
  text, text, text, text, text, text, text, text,
  bigint, bigint, integer, bigint, text, date, jsonb, text, text
);

create function public.record_contract_extraction(
  p_document_key text,
  p_status text,
  p_produto text,
  p_razao_social text,
  p_cnpj text,
  p_representante_nome text,
  p_representante_email text,
  p_representante_telefone text,
  p_valor_total_centavos bigint,
  p_entrada_centavos bigint,
  p_parcelas_qtd integer,
  p_parcela_valor_centavos bigint,
  p_forma_pagamento_descricao text,
  p_data_contrato date,
  p_vigencia_meses integer,
  p_extraction_raw jsonb,
  p_extraction_error text,
  p_extractor_version text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('extracted', 'needs_review', 'failed') then
    raise exception 'invalid extraction status: %', p_status;
  end if;

  update automations.clicksign_contract_data
  set produto = p_produto,
      razao_social = p_razao_social,
      cnpj = p_cnpj,
      representante_nome = p_representante_nome,
      representante_email = p_representante_email,
      representante_telefone = p_representante_telefone,
      valor_total_centavos = p_valor_total_centavos,
      entrada_centavos = p_entrada_centavos,
      parcelas_qtd = p_parcelas_qtd,
      parcela_valor_centavos = p_parcela_valor_centavos,
      forma_pagamento_descricao = p_forma_pagamento_descricao,
      data_contrato = p_data_contrato,
      vigencia_meses = p_vigencia_meses,
      extraction_status = p_status,
      extraction_raw = p_extraction_raw,
      extraction_error = p_extraction_error,
      extractor_version = p_extractor_version,
      attempts = attempts + 1,
      extracted_at = case
        when p_status in ('extracted', 'needs_review') then now()
        else extracted_at
      end
  where document_key = p_document_key;

  if not found then
    raise exception 'no clicksign_contract_data row for document_key %', p_document_key;
  end if;
end;
$$;

revoke execute on function public.record_contract_extraction(
  text, text, text, text, text, text, text, text,
  bigint, bigint, integer, bigint, text, date, integer, jsonb, text, text
) from public, anon, authenticated;
grant execute on function public.record_contract_extraction(
  text, text, text, text, text, text, text, text,
  bigint, bigint, integer, bigint, text, date, integer, jsonb, text, text
) to service_role;

-- 3. Listagem do Hub ganha a validade do contrato -----------------------------
-- O retorno muda (2 colunas a mais), então drop + create. Mesmo gate
-- (can_manage_onboarding_forms) e mesmos grants da 20260818120000.
drop function public.list_onboarding_form_submissions();

create function public.list_onboarding_form_submissions()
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
