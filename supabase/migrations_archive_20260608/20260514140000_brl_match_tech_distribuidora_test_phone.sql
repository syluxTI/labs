-- ============================================================================
-- Atualiza o WhatsApp da Tech Distribuidora pra um número de teste real (do
-- dev), pra validar end-to-end o fluxo de mensagem pré-preenchida pós-match
-- via wa.me. Idempotente: re-rodar só refaz o mesmo UPDATE; se a empresa não
-- existir, é no-op.
-- ============================================================================

UPDATE public.match_vanguard_profiles
SET whatsapp_contact = '61992400376'
WHERE company_id IN (
  SELECT id FROM shared.companies
  WHERE name ILIKE '%Tech Distribuidora%'
     OR trading_name ILIKE '%Tech Distribuidora%'
);
