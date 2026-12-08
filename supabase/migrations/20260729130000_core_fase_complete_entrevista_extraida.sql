-- Imersão gate, critério de entrevista: aceitar a extração pronta como conclusão.
--
-- Contexto: `core.fase_complete('imersao')` exigia uma `entrevista_dono` com
-- `status='completed'`. Só que nada no produto escreve esse status numa
-- entrevista:
--   * `useCompleteCoreMeeting` (src/hooks/core/useCoreMeetings.ts) só é usado
--     pelo QuinzenalMeetingRow — não há botão de "concluir" numa entrevista;
--   * `core-fetch-meeting-artifacts` auto-completa apenas `reuniao_quinzenal`.
-- Resultado em prod: ZERO entrevistas do dono com status='completed' e 25 com
-- extração pronta — ou seja, nenhum ciclo conseguia sair da Imersão.
--
-- O pipeline de entrevista é automático (core-poll-meeting-transcripts →
-- core-fetch-meeting-artifacts → core-extract-interview). A extração pronta É
-- o sinal de conclusão da entrevista: é dela que saem as notas por subcritério
-- que alimentam a matriz. Passa a ser aceita no gate, espelhando o que o front
-- já fazia em `usePhaseQuests` (`m.status === "completed" || m.extraction_status === "ready"`).
--
-- Sem backfill de propósito: nenhum dos 81 ciclos ativos em Imersão satisfaz
-- todos os critérios hoje (todos ainda têm documento por aprovar), então não há
-- avanço em massa. Cada ciclo avança naturalmente pelo trigger `advance_from_doc`
-- quando o consultor aprovar o último documento.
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

    -- Entrevista do dono concluída: ou o consultor marcou manualmente
    -- (status='completed'), ou o pipeline de IA já extraiu as respostas
    -- (extraction_status='ready') — na prática só o segundo acontece.
    SELECT EXISTS(
      SELECT 1 FROM core.meetings
      WHERE cycle_id = p_cycle_id
        AND kind = 'entrevista_dono'
        AND (status = 'completed' OR extraction_status = 'ready')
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

-- Mesmo bug que `advance_from_doc` tinha antes de 20260727130000: o trigger só
-- disparava em `status`, então a mudança de `extraction_status` — agora um dos
-- critérios do gate — nunca reavaliava a fase. O ciclo ficaria parado até um
-- write não relacionado acontecer. Passa a disparar também no UPDATE de
-- extraction_status. O corpo da função não muda.
DROP TRIGGER IF EXISTS advance_from_meeting ON core.meetings;
CREATE TRIGGER advance_from_meeting
  AFTER INSERT OR UPDATE OF status, extraction_status ON core.meetings
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_meeting();
