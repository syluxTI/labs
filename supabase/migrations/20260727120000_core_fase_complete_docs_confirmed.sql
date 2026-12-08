-- Imersão docs gate: trust the explicit client confirmation instead of a crude
-- doc count.
--
-- Before: `count(*) >= 4` over the 4 required slots — buggy (passed with a
-- required slot empty; counted rejected rows) AND wrong policy: the client must
-- resolve EVERY document slot (upload OR "não possui"), not just 4.
--
-- The single source of truth for "all documents resolved" is
-- `core-confirm-imersao-docs` ("Concluir esta etapa"): it validates that every
-- slot has a non-rejected row (file or not_available marker) using the shared
-- slot list, then stamps `cycles.imersao_docs_confirmed_at`. So the gate simply
-- checks that flag — no need to duplicate the 38-slot list in SQL.
-- Other fases unchanged.
CREATE OR REPLACE FUNCTION core.fase_complete(p_cycle_id uuid, p_fase text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'public', 'pg_temp'
AS $function$
DECLARE
  v_engagement_id   uuid;
  v_lideres_skipped boolean;
  v_docs_confirmed  boolean;
  v_termo_signed    boolean;
  v_entrevista_done boolean;
  v_has_leader      boolean;
BEGIN
  SELECT engagement_id, lideres_skipped, (imersao_docs_confirmed_at IS NOT NULL)
    INTO v_engagement_id, v_lideres_skipped, v_docs_confirmed
    FROM core.cycles WHERE id = p_cycle_id;
  IF v_engagement_id IS NULL THEN RETURN false; END IF;

  IF p_fase = 'imersao' THEN
    SELECT EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id AND artifact_type = 'termo_alinhamento' AND status = 'signed'
    ) INTO v_termo_signed;

    SELECT EXISTS(
      SELECT 1 FROM core.meetings
      WHERE cycle_id = p_cycle_id AND kind = 'entrevista_dono' AND status = 'completed'
    ) INTO v_entrevista_done;

    SELECT EXISTS(
      SELECT 1 FROM core.leader_contacts WHERE engagement_id = v_engagement_id
    ) INTO v_has_leader;

    RETURN v_termo_signed
       AND v_entrevista_done
       AND (v_has_leader OR v_lideres_skipped)
       AND v_docs_confirmed;  -- todos os slots resolvidos + cliente concluiu a etapa

  ELSIF p_fase = 'diagnostico' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'checklist_maturidade' AND status = 'signed')
       AND EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'diagnostico_estrutural' AND status = 'signed');

  ELSIF p_fase = 'priorizacao' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'mapa_decisao' AND status = 'signed');

  ELSIF p_fase = 'arquitetura' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'plano_16_semanas' AND status = 'signed');

  ELSIF p_fase = 'execucao_guiada' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'checkpoint_mes3' AND status = 'signed');

  ELSIF p_fase = 'controle' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'relatorio_evolucao_report' AND status = 'signed');

  ELSIF p_fase = 'consolidacao' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'relatorio_final_report' AND status = 'signed');

  ELSE
    RETURN false;
  END IF;
END;
$function$;

-- The cycles advance trigger previously only fired on `lideres_skipped`, so
-- stamping `imersao_docs_confirmed_at` (via "Concluir esta etapa") never
-- re-evaluated the gate — the cycle stayed in Imersão even with everything done.
-- Make it watch the confirmation column too.
CREATE OR REPLACE FUNCTION core.trg_advance_from_cycle_flag()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.lideres_skipped IS DISTINCT FROM OLD.lideres_skipped
     OR NEW.imersao_docs_confirmed_at IS DISTINCT FROM OLD.imersao_docs_confirmed_at THEN
    PERFORM core.advance_fase_if_complete(NEW.id);
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS advance_from_cycle_flag ON core.cycles;
CREATE TRIGGER advance_from_cycle_flag
  AFTER UPDATE OF lideres_skipped, imersao_docs_confirmed_at ON core.cycles
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_cycle_flag();
