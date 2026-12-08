-- O Checklist de Maturidade sai do gate do Diagnóstico.
--
-- Decisão de produto (set/2026): o checklist era metade do critério para o
-- ciclo sair de 'diagnostico' — e os dados mostraram que ele simplesmente não
-- acontece: 1 checklist assinado em toda a prod, com 17 de 18 ciclos ativos
-- parados na fase por causa dele. O dono não tinha trilha até a tela (não é
-- etapa do wizard da Imersão, a sidebar aponta pro Score, nada o avisa), e em
-- vez de construir essa trilha o produto descarta a exigência: o score de
-- maturidade já nasce do pipeline automático (entrevistas extraídas →
-- score-pilar → matriz), que não depende do checklist.
--
-- O que muda: sair do Diagnóstico passa a exigir SÓ o Diagnóstico Estrutural
-- assinado pelo consultor. A tela do checklist continua existindo e quem
-- preencher continua alimentando o confronto Dono × Líder do Score — vira
-- opcional, não gate.
--
-- Efeito imediato esperado: nenhum avanço automático na aplicação (nenhum
-- ciclo tem diagnostico_estrutural assinado hoje); os ciclos destravarão um a
-- um conforme os consultores validarem o Estrutural.
--
-- Espelhado em `src/data/core/fase-quests.ts` (a quest do checklist sai da
-- lista da fase) — os DOIS lugares precisam andar juntos, senão o console
-- mostra "falta o checklist" para um gate que não o exige mais.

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
    -- Só o Diagnóstico Estrutural do consultor. O Checklist de Maturidade
    -- deixou de ser gate (ver cabeçalho) — segue opcional para o Score.
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'diagnostico_estrutural' AND status = 'signed');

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
  'Checa se o cycle cumpre todos os critérios pra fechar a fase informada. O gate do Diagnóstico é só o Diagnóstico Estrutural assinado — o Checklist de Maturidade virou opcional (set/2026).';
