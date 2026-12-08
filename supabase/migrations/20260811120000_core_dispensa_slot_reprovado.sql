-- Dispensa de categoria: slot com marker "não possui" para de travar a Imersão
-- mesmo tendo arquivos reprovados embaixo.
--
-- O problema: `v_docs_validated` exige que TODO slot com arquivo tenha uma
-- versão aprovada. Reprovado não resolve nada — a ideia é que o cliente
-- reenvie. Quando o consultor reprova TODAS as versões de um slot (arquivo
-- corrompido, formato que não abre) e o cliente não reenvia, o ciclo trava na
-- Imersão para sempre: não existia saída pelo lado do consultor, que só podia
-- aprovar um arquivo que sabia estar errado. Aconteceu com a IMOV
-- (dashboards_indicadores, 3 arquivos, 3 reprovados) — 37 dos 38 slots
-- resolvidos e a fase parada por um.
--
-- A saída é o mesmo marker `not_available` que o cliente já usa no "não
-- possuo": agora o consultor também pode plantá-lo, e ele resolve o slot com
-- ou sem arquivos. Os arquivos reprovados continuam na tabela como histórico —
-- nada é apagado. Um upload novo no slot derruba o marker
-- (trigger clear_slot_not_available) e o slot volta a exigir aprovação.
--
-- Espelhado em `tallyDocValidation` (src/hooks/core/useOnboardingDocuments.ts)
-- e na edge function core-conclude-doc-validation. Os três precisam concordar.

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
  v_docs_signed_off boolean;
  v_termo_signed    boolean;
  v_entrevista_done boolean;
  v_has_leader      boolean;
BEGIN
  SELECT engagement_id,
         lideres_skipped,
         (imersao_docs_confirmed_at IS NOT NULL),
         (imersao_docs_validated_at IS NOT NULL)
    INTO v_engagement_id, v_lideres_skipped, v_docs_confirmed, v_docs_signed_off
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
    --
    -- O terceiro NOT bool_or é a dispensa: um marker `not_available` resolve o
    -- slot mesmo com arquivos reprovados. Sem ele, reprovar todas as versões
    -- de um slot prende o ciclo na Imersão até o cliente reenviar — e se ele
    -- nunca reenvia, para sempre.
    SELECT NOT EXISTS(
      SELECT 1 FROM core.onboarding_documents d
      WHERE d.engagement_id = v_engagement_id
      GROUP BY d.slot
      HAVING bool_or(d.file_path IS NOT NULL)
         AND NOT bool_or(d.analysis_status = 'approved')
         AND NOT bool_or(d.analysis_status = 'not_available')
    ) INTO v_docs_validated;

    RETURN v_termo_signed
       AND v_entrevista_done
       AND (v_has_leader OR v_lideres_skipped)
       AND v_docs_confirmed    -- cliente resolveu todos os slots + concluiu a etapa
       AND v_docs_validated    -- todo arquivo enviado tem versão aprovada ou dispensa
       AND v_docs_signed_off;  -- consultor clicou "concluir validação"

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

COMMENT ON FUNCTION core.fase_complete(uuid, text) IS
  'Checa se o cycle cumpre todos os critérios pra fechar a fase informada. Na Imersão, um slot com marker "não possui"/dispensa não exige aprovação, mesmo tendo arquivos reprovados.';
