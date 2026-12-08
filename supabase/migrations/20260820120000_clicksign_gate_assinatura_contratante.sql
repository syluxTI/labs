-- Gate de assinatura do contratante na automação ClickSign.
--
-- Problema (caso Fernando Pires, 2026-08-19): um documento fecha SOZINHO
-- quando o prazo vence (`deadline` → `document_closed`) mesmo com ZERO
-- assinaturas, e a fase 2 baixava o PDF em qualquer evento de fechamento —
-- o e-mail de onboarding saía para um contrato que ninguém assinou.
--
-- A partir daqui o fluxo só anda quando o CONTRATANTE assinou, em 2 camadas:
--   * fase 2 (webhook): o download do PDF só acontece se já existir ao menos
--     um evento `sign` do documento na tabela — RPC clicksign_sign_event_count.
--   * fase 3 (extração): o representante extraído do PDF (telefone/e-mail/nome)
--     precisa bater com um assinante que TEM evento `sign` — a fila passa a
--     devolver esses assinantes (signed_signers) no lugar do envelope de
--     signers do documento (que lista quem DEVERIA assinar, não quem assinou).
--
-- A identificação fina do contratante não dá para acontecer no webhook: o
-- telefone/e-mail dele só existem dentro do PDF, que ainda não foi baixado.

-- 1. RPC do gate da fase 2: quantos eventos `sign` o documento já tem --------
create or replace function public.clicksign_sign_event_count(
  p_document_key text
)
returns integer
language sql
security definer
set search_path = ''
as $$
  select count(*)::integer
  from automations.clicksign_events
  where document_key = p_document_key
    and event_name = 'sign';
$$;

revoke execute on function public.clicksign_sign_event_count(text)
  from public, anon, authenticated;
grant execute on function public.clicksign_sign_event_count(text)
  to service_role;

-- 2. Fila de extração passa a devolver quem ASSINOU (eventos `sign`) ---------
-- O retorno muda (signers → signed_signers), então drop + create.
drop function public.list_pending_contract_extractions(integer);

create function public.list_pending_contract_extractions(
  p_limit integer default 5
)
returns table (
  document_key text,
  storage_bucket text,
  storage_path text,
  attempts integer,
  template_key text,
  signed_signers jsonb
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
    coalesce(s.signed_signers, '[]'::jsonb) as signed_signers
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
  left join lateral (
    select jsonb_agg(jsonb_build_object(
             'name', ev.payload -> 'event' -> 'data' -> 'signer' ->> 'name',
             'email', ev.payload -> 'event' -> 'data' -> 'signer' ->> 'email',
             'phone_number', ev.payload -> 'event' -> 'data' -> 'signer' ->> 'phone_number'
           )) as signed_signers
    from automations.clicksign_events ev
    where ev.document_key = d.document_key
      and ev.event_name = 'sign'
  ) s on true
  where d.extraction_status in ('pending', 'failed')
    and d.attempts < 5
  order by d.created_at
  limit p_limit;
$$;

revoke execute on function public.list_pending_contract_extractions(integer)
  from public, anon, authenticated;
grant execute on function public.list_pending_contract_extractions(integer)
  to service_role;
