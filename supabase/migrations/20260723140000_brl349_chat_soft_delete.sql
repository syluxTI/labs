-- BRL-349 — soft-delete de mensagens de chat (Vanguard + CORE).
--
-- Cada lado só apaga a PRÓPRIA mensagem (gate na UI + no WHERE do UPDATE):
--   * Cliente apaga a própria (sender_type='client') → o cliente vê
--     "Você apagou esta mensagem"; a EQUIPE continua vendo o conteúdo com
--     "Apagado pelo cliente".
--   * Equipe apaga a própria (sender_type='staff') → some para o CLIENTE
--     (escondido via RLS abaixo); a equipe vê riscado "Apagada pela equipe".
--
-- Quem apagou é derivável do sender_type da mensagem (cada um só apaga o seu),
-- então guardamos só deleted_at + deleted_by (auditoria). O UPDATE em si já é
-- coberto pelas policies existentes (cliente edita a própria; staff atualiza
-- via is_internal_staff) e o trigger de edição só reage a mudança de content.
--
-- Idempotente.

alter table public.chat_messages
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid;

-- Esconde do CLIENTE as mensagens que a EQUIPE apagou (staff-deleted). As
-- apagadas pelo próprio cliente (sender_type='client') continuam visíveis pra
-- ele (viram o placeholder "Você apagou"). Staff/admin/participantes veem tudo
-- pelas suas próprias policies (inalteradas).
drop policy if exists "Clients can view own company messages" on public.chat_messages;
create policy "Clients can view own company messages"
  on public.chat_messages
  for select
  using (
    shared.user_in_company(auth.uid(), company_id)
    and not (deleted_at is not null and sender_type = 'staff')
  );
