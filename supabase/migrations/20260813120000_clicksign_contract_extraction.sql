-- Fase 3 da automação ClickSign: extração de dados dos PDFs assinados.
--
-- O edge function clicksign-extract-contract (invocado por pg_cron, abaixo)
-- lê os PDFs do bucket contratos-clicksign, extrai os campos por regex
-- ancorada + validação determinística e grava aqui. A linha nasce `pending`
-- junto com o registro do PDF (record_clicksign_signed_contract, alterada
-- abaixo) e termina em extracted | needs_review | failed.
--
-- PRÉ-REQUISITOS — o cron 401a (no-op inofensivo) até AMBOS existirem:
--   1. vault.secrets `clicksign_extract_cron_secret` (usado pelo job abaixo)
--   2. o mesmo valor no env da função como CLICKSIGN_EXTRACT_CRON_SECRET
--      (`supabase secrets set CLICKSIGN_EXTRACT_CRON_SECRET=...`)
-- A função é fail-closed sem (2) — mergear esta migração não extrai nada
-- sozinho, por design.

-- 1. Tabela de dados extraídos (1:1 com o PDF assinado) -----------------------
create table automations.clicksign_contract_data (
  document_key text primary key
    references automations.clicksign_signed_contracts(document_key),
  -- iron | vanguard, via template.key do payload (mapa no edge function);
  -- template desconhecido fica null + needs_review.
  produto text,
  razao_social text,
  cnpj text,                    -- 14 dígitos, validado por dígito verificador
  representante_nome text,
  representante_cpf text,       -- 11 dígitos, validado por dígito verificador
  representante_email text,
  representante_telefone text,  -- E.164 (+55...), regra BRL-207
  endereco text,
  valor_total_centavos bigint,
  entrada_centavos bigint,
  parcelas_qtd integer,
  parcela_valor_centavos bigint,
  forma_pagamento_descricao text, -- trecho original ("... em 10x no cartão")
  data_contrato date,
  extraction_status text not null default 'pending'
    check (extraction_status in ('pending', 'extracted', 'needs_review', 'failed')),
  -- Trechos brutos capturados por campo + flags de validação (auditoria).
  extraction_raw jsonb,
  extraction_error text,
  extractor_version text,       -- ex. 'regex-v1'; permite reprocessar após fix
  attempts integer not null default 0,
  extracted_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table automations.clicksign_contract_data is
  'Dados estruturados extraídos do PDF assinado de cada contrato ClickSign (fase 3). pending → extracted | needs_review | failed.';
comment on column automations.clicksign_contract_data.extraction_status is
  'pending: aguardando extração; extracted: todos os campos + validações ok; needs_review: extração incompleta ou validação reprovou (fila humana, não re-tentada); failed: erro transiente, re-tentada até 5x.';

create index clicksign_contract_data_status_idx
  on automations.clicksign_contract_data (extraction_status);

alter table automations.clicksign_contract_data enable row level security;
-- RLS ligado sem policies: mesma postura das demais tabelas do schema —
-- acesso só via RPCs SECURITY DEFINER / service_role.

-- 2. Fase 2 passa a semear a pendência ----------------------------------------
-- Mesma assinatura; além do upsert do PDF, insere a linha pending da fase 3.
-- on conflict do nothing: um retry de download não rebaixa uma linha já
-- extraída de volta para pending.
create or replace function public.record_clicksign_signed_contract(
  p_document_key text,
  p_storage_path text,
  p_file_size bigint,
  p_source_event_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into automations.clicksign_signed_contracts
    (document_key, storage_path, file_size, source_event_id)
  values
    (p_document_key, p_storage_path, p_file_size, p_source_event_id)
  on conflict (document_key) do update
    set storage_path = excluded.storage_path,
        file_size = excluded.file_size,
        source_event_id = excluded.source_event_id,
        downloaded_at = now();

  insert into automations.clicksign_contract_data (document_key)
  values (p_document_key)
  on conflict (document_key) do nothing;
end;
$$;

-- (grants da função preservados da migração 20260812230000: service_role only)

-- 3. RPC: fila de extração ----------------------------------------------------
-- Devolve pendentes/failed (needs_review NÃO volta — é fila humana) com o
-- template_key e os signatários do último evento do documento (preferindo um
-- evento que tenha template, i.e. o envelope completo do documento).
create or replace function public.list_pending_contract_extractions(
  p_limit integer default 5
)
returns table (
  document_key text,
  storage_bucket text,
  storage_path text,
  attempts integer,
  template_key text,
  signers jsonb
)
language sql
security definer
set search_path = ''
as $$
  select
    d.document_key,
    c.storage_bucket,
    c.storage_path,
    d.attempts,
    e.payload -> 'document' -> 'template' ->> 'key' as template_key,
    coalesce(e.payload -> 'document' -> 'signers', '[]'::jsonb) as signers
  from automations.clicksign_contract_data d
  join automations.clicksign_signed_contracts c on c.document_key = d.document_key
  left join lateral (
    select ev.payload
    from automations.clicksign_events ev
    where ev.document_key = d.document_key
    order by (ev.payload -> 'document' -> 'template' ->> 'key') is not null desc,
             ev.received_at desc
    limit 1
  ) e on true
  where d.extraction_status in ('pending', 'failed')
    and d.attempts < 5
  order by d.created_at
  limit p_limit;
$$;

revoke execute on function public.list_pending_contract_extractions(integer)
  from public, anon, authenticated;
grant execute on function public.list_pending_contract_extractions(integer)
  to service_role;

-- 4. RPC: gravação do resultado ----------------------------------------------
create or replace function public.record_contract_extraction(
  p_document_key text,
  p_status text,
  p_produto text,
  p_razao_social text,
  p_cnpj text,
  p_representante_nome text,
  p_representante_cpf text,
  p_representante_email text,
  p_representante_telefone text,
  p_endereco text,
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
      representante_cpf = p_representante_cpf,
      representante_email = p_representante_email,
      representante_telefone = p_representante_telefone,
      endereco = p_endereco,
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
  text, text, text, text, text, text, text, text, text, text,
  bigint, bigint, integer, bigint, text, date, jsonb, text, text
) from public, anon, authenticated;
grant execute on function public.record_contract_extraction(
  text, text, text, text, text, text, text, text, text, text,
  bigint, bigint, integer, bigint, text, date, jsonb, text, text
) to service_role;

-- 5. pg_cron: invoca a função a cada 5 min (espelho do gsengage-sync) ---------
do $$
begin
  if exists (select 1 from cron.job where jobname = 'clicksign-extract-contract-5min') then
    perform cron.unschedule('clicksign-extract-contract-5min');
  end if;

  perform cron.schedule(
    'clicksign-extract-contract-5min',
    '*/5 * * * *',
    $cron$
      select net.http_post(
        url := 'https://blrufsaciiefiujeeifn.supabase.co/functions/v1/clicksign-extract-contract',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || coalesce(
            (select decrypted_secret from vault.decrypted_secrets
             where name = 'clicksign_extract_cron_secret' limit 1),
            ''
          )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 120000
      );
    $cron$
  );
end$$;
