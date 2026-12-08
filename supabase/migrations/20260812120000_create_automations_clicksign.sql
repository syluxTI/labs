-- Schema `automations`: destino de integrações externas (webhooks etc.).
-- Primeira tabela: eventos de documento da ClickSign, gravados pelo edge
-- function clicksign-webhook após verificação do HMAC.
--
-- O schema NÃO entra em `api.schemas` (PostgREST) — de propósito. A escrita
-- passa pela função SECURITY DEFINER `public.ingest_clicksign_event`, então
-- nada aqui fica acessível via REST, nem para service_role, sem mexer na
-- config de API do projeto (que em prod só muda via Dashboard/Management API).

create schema if not exists automations;

create table automations.clicksign_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null,
  occurred_at timestamptz,
  document_key text,
  document_filename text,
  document_status text,
  fully_signed boolean not null default false,
  -- Payload bruto da entrega (contém PII dos signatários — nome/email/CPF).
  -- Fica no banco, nunca em logs de função.
  payload jsonb not null,
  received_at timestamptz not null default now()
);

comment on table automations.clicksign_events is
  'Entregas de webhook da ClickSign (1 linha por evento). Dedupe por (document_key, event_name, occurred_at).';

-- ClickSign reenvia entregas que falharam/expiraram; o mesmo evento lógico
-- chega mais de uma vez. Índice parcial: eventos sem document_key/occurred_at
-- (formatos inesperados) sempre entram, para não perder nada na fase de teste.
create unique index clicksign_events_dedupe_idx
  on automations.clicksign_events (document_key, event_name, occurred_at)
  where document_key is not null and occurred_at is not null;

create index clicksign_events_document_key_idx
  on automations.clicksign_events (document_key);

-- RLS ligado sem policies: nenhum acesso via roles de API. O INSERT entra
-- pela função SECURITY DEFINER abaixo (dona = postgres, dona da tabela).
alter table automations.clicksign_events enable row level security;

-- RPC de ingestão, no schema public (exposto) para o supabase-js do edge
-- function conseguir chamar. Execução restrita a service_role.
create or replace function public.ingest_clicksign_event(
  p_event_name text,
  p_occurred_at timestamptz,
  p_document_key text,
  p_document_filename text,
  p_document_status text,
  p_fully_signed boolean,
  p_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into automations.clicksign_events
    (event_name, occurred_at, document_key, document_filename,
     document_status, fully_signed, payload)
  values
    (p_event_name, p_occurred_at, p_document_key, p_document_filename,
     p_document_status, coalesce(p_fully_signed, false), p_payload)
  on conflict (document_key, event_name, occurred_at)
    where document_key is not null and occurred_at is not null
    do nothing
  returning id into v_id;
  -- v_id nulo = entrega duplicada (retry da ClickSign) — não é erro.
  return v_id;
end;
$$;

revoke execute on function public.ingest_clicksign_event(
  text, timestamptz, text, text, text, boolean, jsonb
) from public, anon, authenticated;

grant execute on function public.ingest_clicksign_event(
  text, timestamptz, text, text, text, boolean, jsonb
) to service_role;
