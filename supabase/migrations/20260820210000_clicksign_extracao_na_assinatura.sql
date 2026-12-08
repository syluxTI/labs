-- Extração já na ASSINATURA do CONTRATANTE — sem esperar o fechamento.
--
-- O webhook (fase 2) passa a baixar o PDF no evento `sign`, MAS só grava no
-- bucket (e semeia a fila do cron) quando o assinante daquele evento é o
-- CONTRATANTE: o PDF é lido em memória, o representante é extraído do texto
-- (extract.ts) e comparado com o assinante da entrega (signature-match.ts).
-- Assinatura de testemunha/BRL não armazena nada. O fechamento grava a versão
-- final assinada por cima, gateado pela nova RPC abaixo (só se o contratante
-- já assinou). O gate da fase 3 segue decidindo o envio do e-mail.
--
-- Re-arm: record_clicksign_signed_contract re-arma linha `failed` de volta
-- para `pending` (attempts zerados) a cada download novo (nova assinatura do
-- contratante ou reentrega do fechamento) — um arquivo novo é informação
-- nova, mesmo depois das 5 tentativas esgotadas. `needs_review` (fila humana)
-- e `extracted` (concluída) NÃO são tocadas.

-- Gate do fechamento: baixar a versão final só faz sentido se o documento já
-- foi baixado na assinatura do contratante. Substitui o gate por contagem de
-- eventos `sign` (clicksign_sign_event_count, abaixo removida), que não
-- distinguia QUEM tinha assinado.
create function public.clicksign_contract_downloaded(
  p_document_key text
)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from automations.clicksign_signed_contracts
    where document_key = p_document_key
  );
$$;

revoke execute on function public.clicksign_contract_downloaded(text)
  from public, anon, authenticated;
grant execute on function public.clicksign_contract_downloaded(text)
  to service_role;

drop function public.clicksign_sign_event_count(text);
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

  update automations.clicksign_contract_data
  set extraction_status = 'pending',
      attempts = 0,
      extraction_error = null
  where document_key = p_document_key
    and extraction_status = 'failed';
end;
$$;

-- (grants preservados da migração 20260812230000: service_role only)
