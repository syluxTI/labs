-- BRL-339: bloqueio de horário aplicado no banco (backstop).
--
-- core.compute_host_availability já respeita shared.consultant_blocked_times,
-- mas só os fluxos públicos de entrevista (dono/líder) passam por ele antes de
-- gravar. Os agendamentos internos de staff gravam direto em core.meetings sem
-- nenhum gate de bloqueio:
--   useScheduleCoreMeeting / useScheduleQuinzenalMeeting  (insert do front)
--   core-transfer-meeting        (troca de host; só checa colisão de reunião)
--   core-reschedule-meeting      (kinds != entrevista_dono; sem revalidação)
--
-- Este trigger torna a regra inviolável: nenhuma reunião ATIVA
-- (scheduled/confirmed) pode sobrepor um bloqueio manual do seu host. Espelha
-- exatamente a cláusula do RPC (overlap meia-aberta [start, end), sem buffer,
-- ignorando product — ver 20260707150000_unify_consultant_blocked_times_shared).
--
-- Escopo: só o HOST (consultant_user_id). O bloqueio do consultor do ciclo
-- (quando != host) continua sendo tratado no app (cs-pool.ts), porque depende
-- de semântica de produto derivada de engagement_id.
--
-- Não isenta service_role: transfer/reschedule rodam como service_role e são
-- justamente parte do buraco. Reparos/migrações deliberados usam o escape
-- hatch:  SET LOCAL core.bypass_block_check = 'on';

CREATE OR REPLACE FUNCTION core.enforce_meeting_not_blocked()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'core', 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  -- Só reuniões ativas ocupam a agenda; cancelled/completed/no_show passam.
  IF NEW.status NOT IN ('scheduled', 'confirmed') THEN
    RETURN NEW;
  END IF;

  -- Em UPDATE, só revalida se host/data/horário/status relevantes mudaram —
  -- updates de metadados (gcal_event_id, meet_link, etc.) não disparam checagem.
  IF TG_OP = 'UPDATE'
     AND NEW.consultant_user_id IS NOT DISTINCT FROM OLD.consultant_user_id
     AND NEW.session_date       IS NOT DISTINCT FROM OLD.session_date
     AND NEW.start_time         IS NOT DISTINCT FROM OLD.start_time
     AND NEW.end_time           IS NOT DISTINCT FROM OLD.end_time
     AND NEW.status             IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  -- Escape hatch para reparos/migrações deliberados.
  IF current_setting('core.bypass_block_check', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM shared.consultant_blocked_times b
    WHERE b.consultant_id = NEW.consultant_user_id
      AND b.block_date = NEW.session_date
      AND NOT (NEW.start_time >= b.end_time OR NEW.end_time <= b.start_time)
  ) THEN
    -- String estável 'slot_blocked' para o front casar e exibir aviso amigável.
    RAISE EXCEPTION 'slot_blocked'
      USING DETAIL = format(
              'host=%s, data=%s, horario=%s-%s',
              NEW.consultant_user_id, NEW.session_date,
              NEW.start_time, NEW.end_time
            ),
            HINT = 'O horario esta bloqueado na agenda do consultor (BRL-339).';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tg_enforce_meeting_not_blocked ON core.meetings;
CREATE TRIGGER tg_enforce_meeting_not_blocked
  BEFORE INSERT OR UPDATE ON core.meetings
  FOR EACH ROW EXECUTE FUNCTION core.enforce_meeting_not_blocked();

COMMENT ON FUNCTION core.enforce_meeting_not_blocked() IS
  'BRL-339: backstop no banco — nenhuma reunião ativa pode sobrepor um bloqueio (shared.consultant_blocked_times) do seu host. Espelha a cláusula do RPC compute_host_availability. Bypass via SET LOCAL core.bypass_block_check = ''on''.';
