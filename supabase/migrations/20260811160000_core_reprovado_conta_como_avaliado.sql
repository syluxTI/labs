-- Reprovar É avaliar: um slot só trava enquanto tem arquivo que o consultor
-- não decidiu.
--
-- A regra anterior tratava reprovado como "pendente de reenvio": o slot só
-- liberava com uma versão aprovada. Isso está errado quanto ao processo. Quando
-- o consultor reprova, ele avaliou — olhou o arquivo e concluiu que não serve
-- como evidência. Decisão tomada. O cliente não precisa reenviar e o ciclo
-- segue para o Diagnóstico; o documento reprovado apenas não entra na nota
-- (nota é evidência, e evidência que não presta não pontua — os dados
-- confirmam: em prod só documento aprovado tem nota).
--
-- O efeito da regra antiga era prender o ciclo indefinidamente numa decisão
-- que já tinha sido tomada. A 20260811120000 tentou resolver com uma dispensa
-- manual do consultor; com a regra correta essa saída fica sem uso e o marker
-- volta a ser só a declaração do cliente ("não possuo").
--
-- O que continua travando: arquivo em `pending` (ou qualquer estado não
-- terminal) — aí falta o trabalho do consultor, não do cliente.
--
-- Destrava 3 ciclos parados hoje só por slots com todos os arquivos reprovados
-- (IMOV, Circuito Solar, Gaby Marketing). Os demais seguem parados por
-- documento sem avaliar, que é o correto.
--
-- Espelhado em `@/lib/core/doc-validation` (tallyDocValidation / isEvaluated) e
-- nas edge functions core-conclude-doc-validation e core-confirm-imersao-docs.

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

    -- Todo arquivo real precisa estar avaliado. Aprovado e reprovado são os
    -- dois desfechos de uma avaliação; qualquer outro estado significa que o
    -- consultor ainda não decidiu. Sem GROUP BY: a regra é por arquivo, não
    -- por slot — não existe mais "o slot precisa de UMA versão aprovada".
    -- Markers "não possui" têm file_path NULL e ficam de fora naturalmente.
    SELECT NOT EXISTS(
      SELECT 1 FROM core.onboarding_documents d
      WHERE d.engagement_id = v_engagement_id
        AND d.file_path IS NOT NULL
        AND d.analysis_status NOT IN ('approved', 'rejected')
    ) INTO v_docs_validated;

    RETURN v_termo_signed
       AND v_entrevista_done
       AND (v_has_leader OR v_lideres_skipped)
       AND v_docs_confirmed    -- cliente resolveu todos os slots + concluiu a etapa
       AND v_docs_validated    -- todo arquivo enviado foi avaliado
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
  'Checa se o cycle cumpre todos os critérios pra fechar a fase informada. Na Imersão, todo arquivo precisa estar avaliado — aprovado OU reprovado; reprovar é uma avaliação concluída, não um pedido de reenvio.';
