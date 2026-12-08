-- Minimização de dados na fase 3 ClickSign: parar de COLETAR o CPF do
-- representante e o endereço extraídos do contrato.
--
-- O CPF continua sendo lido em memória pelo extrator para a validação cruzada
-- com os signatários do payload (flag cpf_entre_signatarios) — só não é mais
-- persistido em coluna nem nos snippets de auditoria de extraction_raw.
-- O endereço deixa de ser extraído por completo.

-- 1. Limpa o que já foi gravado nesses campos (linhas de teste da ativação;
--    idempotente para qualquer linha futura) — inclusive nos snippets jsonb,
--    que guardavam o trecho bruto capturado.
update automations.clicksign_contract_data
set extraction_raw = extraction_raw
  #- '{snippets,representante_cpf}'
  #- '{snippets,representante}'
  #- '{snippets,endereco}'
  #- '{snippets,bloco_contratante}'
where extraction_raw is not null;

alter table automations.clicksign_contract_data
  drop column representante_cpf,
  drop column endereco;

-- 2. RPC de gravação com a assinatura nova (2 parâmetros a menos). A
--    assinatura mudou, então é drop + create (create or replace criaria um
--    overload e o PostgREST reclamaria de ambiguidade).
drop function public.record_contract_extraction(
  text, text, text, text, text, text, text, text, text, text,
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
  bigint, bigint, integer, bigint, text, date, jsonb, text, text
) from public, anon, authenticated;
grant execute on function public.record_contract_extraction(
  text, text, text, text, text, text, text, text,
  bigint, bigint, integer, bigint, text, date, jsonb, text, text
) to service_role;
