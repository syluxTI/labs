-- Comparecimento do cliente em entrevistas do CORE (dono/líder).
--
-- Quando a transcrição de uma entrevista não é puxada, o staff
-- (admin/consultor/CS) responde no card da Agenda se o cliente compareceu.
-- status='no_show' já era permitido pelo CHECK de core.meetings desde a
-- criação da tabela, mas nunca era gravado por nenhum código; estas colunas
-- guardam a resposta e a auditoria (quem respondeu e quando).

ALTER TABLE "core"."meetings"
  ADD COLUMN IF NOT EXISTS "attendance_answer" text,
  ADD COLUMN IF NOT EXISTS "attendance_marked_by" uuid,
  ADD COLUMN IF NOT EXISTS "attendance_marked_at" timestamptz;

ALTER TABLE "core"."meetings"
  DROP CONSTRAINT IF EXISTS "meetings_attendance_answer_check";
ALTER TABLE "core"."meetings"
  ADD CONSTRAINT "meetings_attendance_answer_check"
  CHECK ("attendance_answer" IS NULL OR "attendance_answer" IN ('attended', 'no_show'));

COMMENT ON COLUMN "core"."meetings"."attendance_answer" IS
  'Resposta manual do staff à pergunta "o cliente compareceu?" quando a transcrição não foi puxada. attended = compareceu (aguardando transcrição); no_show = não compareceu (status da reunião vira no_show). Resetada pelo core-reschedule-meeting ao reagendar.';
COMMENT ON COLUMN "core"."meetings"."attendance_marked_by" IS
  'auth.users.id do staff que respondeu a pergunta de comparecimento (sem FK, segue o padrão de scheduled_by).';
COMMENT ON COLUMN "core"."meetings"."attendance_marked_at" IS
  'Quando a pergunta de comparecimento foi respondida.';
