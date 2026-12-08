-- Recovery one-off: 2 líderes (Daniel e Josefina) marcaram entrevista hoje
-- em 2026-05-23 ~22:08-22:11, mas o core-create-meeting falhou com 500
-- por causa de credenciais Google Workspace dessincronizadas no Supabase
-- Secrets (invalid_client). Resultado: meetings ficaram com status='cancelled'
-- e meeting_url/google_calendar_event_id=NULL, MAS os booking_tokens foram
-- marcados como consumed_at, o que impede os líderes de reusarem o link.
--
-- Esta migração:
--   1. Deleta as 2 meetings cancelled (placeholders sem GCal event).
--   2. Reseta consumed_at + consumed_meeting_id dos 2 booking_tokens
--      correspondentes pra que os líderes consigam rebookar pelo link
--      original (que ainda está dentro do expires_at 2026-06-06).
--
-- Pré-requisito pra que o rebook funcione de verdade: as credenciais
-- GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_WORKSPACE_REFRESH_TOKEN
-- nas Supabase Secrets precisam estar todas alinhadas com o mesmo OAuth
-- client (fora do escopo desta migration — só você consegue tocar Secrets).

-- 1) Reset dos tokens (ANTES de deletar a meeting porque consumed_meeting_id
--    é FK ON DELETE CASCADE/SET — deixar limpo evita race conditions).
UPDATE core.booking_tokens
SET consumed_at = NULL, consumed_meeting_id = NULL
WHERE id IN (
  '1d734900-2730-4bf5-9fbf-5355aac2ec9a',  -- Daniel
  '20ab7be6-2013-4841-b867-7ea5cbb07e66'   -- Josefina
);

-- 2) Deleta as 2 meetings cancelled sem GCal event.
DELETE FROM core.meetings
WHERE id IN (
  'e94dbbe9-0370-40fc-b38c-b7f7ee5b2038',  -- Daniel, 2026-05-25 15:00
  '72ccc222-8205-4d15-a76e-d71b9b80f13b'   -- Josefina, 2026-05-25 11:00
)
  AND status = 'cancelled'
  AND meeting_url IS NULL;
