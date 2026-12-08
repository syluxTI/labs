-- Fase 2 da automação ClickSign: guardar o PDF assinado no Storage.
--
-- Quando um contrato fecha assinado (auto_close/close/document_closed), o
-- edge function clicksign-webhook baixa o `signed_file_url` do payload (link
-- temporário da ClickSign) e grava o arquivo no bucket privado
-- `contratos-clicksign`. Esta migração cria o bucket e a tabela de rastreio.

-- 1. Bucket privado -----------------------------------------------------------
-- Sem policies em storage.objects de propósito: nenhum acesso via anon/
-- authenticated; só o service_role (que bypassa RLS) escreve e lê. Download
-- para humanos sai por signed URL gerada por quem tem service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'contratos-clicksign',
  'contratos-clicksign',
  false,
  20971520, -- 20 MB
  array['application/pdf']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- 2. Rastreio: 1 linha por contrato assinado ----------------------------------
create table automations.clicksign_signed_contracts (
  document_key text primary key,
  storage_bucket text not null default 'contratos-clicksign',
  storage_path text not null,
  file_size bigint,
  -- Evento que originou o download (null quando veio de um retry deduplicado).
  source_event_id uuid references automations.clicksign_events(id),
  downloaded_at timestamptz not null default now()
);

comment on table automations.clicksign_signed_contracts is
  'PDF assinado de cada contrato ClickSign fechado, baixado para o bucket contratos-clicksign pelo clicksign-webhook.';

create index clicksign_signed_contracts_source_event_idx
  on automations.clicksign_signed_contracts (source_event_id);

alter table automations.clicksign_signed_contracts enable row level security;
-- RLS ligado sem policies: mesma postura da clicksign_events — escrita só
-- pela função SECURITY DEFINER abaixo.

-- 3. RPC de registro (schema public, exposto; execução só service_role) -------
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
end;
$$;

revoke execute on function public.record_clicksign_signed_contract(
  text, text, bigint, uuid
) from public, anon, authenticated;

grant execute on function public.record_clicksign_signed_contract(
  text, text, bigint, uuid
) to service_role;
