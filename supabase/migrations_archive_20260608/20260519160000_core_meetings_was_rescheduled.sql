-- Adiciona `was_rescheduled` em core.meetings — flag setada pela edge function
-- core-reschedule-meeting quando uma reunião muda de horário. Equivalente à
-- coluna homônima em public.consulting_sessions (Vanguard); usada pra UI
-- diferenciar reuniões originais de reagendadas em telas como /core/agenda.

ALTER TABLE core.meetings
  ADD COLUMN IF NOT EXISTS was_rescheduled boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN core.meetings.was_rescheduled IS
  'TRUE quando essa row teve session_date/start_time alterados via core-reschedule-meeting. Flag de UI — não bloqueia regras de negócio.';
