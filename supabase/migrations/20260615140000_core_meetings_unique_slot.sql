-- Blindagem contra double-booking no CORE.
--
-- Sintoma (BRL-91): o mesmo host (consultora Renata / CS) era marcado em dois
-- agendamentos no mesmo horário. A validação de disponibilidade nas edge
-- functions (validateHostSlot → compute_host_availability) é só um check
-- TOCTOU: dois bookings quase simultâneos liam a disponibilidade antes de
-- qualquer um inserir, ambos passavam e ambos inseriam o mesmo slot.
--
-- Este índice único parcial garante atomicamente que não existam DUAS
-- reuniões ativas (scheduled/confirmed) para o mesmo host no mesmo
-- (data, horário de início). Reuniões canceladas/concluídas não contam,
-- então remarcar/cancelar e reusar o slot continua funcionando.
--
-- As edge functions de booking (core-book-leader-interview /
-- core-book-dono-interview) tratam a violação 23505 retornando 409
-- "horário indisponível".

CREATE UNIQUE INDEX IF NOT EXISTS core_meetings_host_slot_active_uniq
  ON core.meetings (consultant_user_id, session_date, start_time)
  WHERE status IN ('scheduled', 'confirmed');

COMMENT ON INDEX core.core_meetings_host_slot_active_uniq IS
  'Impede double-booking: 1 reunião ativa por host + data + horário de início (status scheduled/confirmed).';
