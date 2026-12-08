-- Imersão gate, 2ª trava de documentos: o CONSULTOR precisa validar (aprovar +
-- pontuar) todo documento enviado antes do ciclo avançar para Diagnóstico.
--
-- Contexto: `20260727120000` já exige que o CLIENTE resolva todos os slots
-- (arquivo OU "não possui") via `imersao_docs_confirmed_at`. Agora somamos a
-- validação humana: nenhum slot pode ter um arquivo real sem uma versão
-- aprovada pelo consultor. Markers "não possui" (sem arquivo) não precisam de
-- validação; um arquivo pendente/rejeitado sem aprovação trava o avanço.
--
-- Os dois critérios são complementares:
--   * v_docs_confirmed  — todo slot resolvido + cliente concluiu a etapa;
--   * v_docs_validated  — todo arquivo enviado foi aprovado pelo consultor.
-- Espelhado no front em usePhaseQuests (quest `docs_validated`).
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
  v_docs_validated  boolean;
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

    -- Todo slot que tem um arquivo real precisa ter uma versão aprovada.
    -- bool_or por slot: se algum slot tem arquivo (file_path IS NOT NULL) mas
    -- nenhuma linha aprovada, ele é retornado e a trava fecha. Slots só com
    -- marker "não possui" (sem arquivo) e slots já com um arquivo aprovado
    -- (mesmo que exista um rejeitado antigo) não travam.
    SELECT NOT EXISTS(
      SELECT 1 FROM core.onboarding_documents d
      WHERE d.engagement_id = v_engagement_id
      GROUP BY d.slot
      HAVING bool_or(d.file_path IS NOT NULL)
         AND NOT bool_or(d.analysis_status = 'approved')
    ) INTO v_docs_validated;

    RETURN v_termo_signed
       AND v_entrevista_done
       AND (v_has_leader OR v_lideres_skipped)
       AND v_docs_confirmed    -- cliente resolveu todos os slots + concluiu a etapa
       AND v_docs_validated;   -- consultor aprovou todos os arquivos enviados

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

-- O trigger de documentos só disparava AFTER INSERT, então a APROVAÇÃO de um
-- documento (um UPDATE de analysis_status) nunca reavaliava o gate — o ciclo
-- ficava parado em Imersão mesmo com o último documento validado. Passa a
-- disparar também no UPDATE da coluna analysis_status. O corpo da função não
-- muda (lê NEW.engagement_id, acha o ciclo ativo e chama advance_fase_if_complete).
DROP TRIGGER IF EXISTS advance_from_doc ON core.onboarding_documents;
CREATE TRIGGER advance_from_doc
  AFTER INSERT OR UPDATE OF analysis_status ON core.onboarding_documents
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_doc();
