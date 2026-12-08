-- Imersão: a validação dos documentos passa a ter um "concluir" explícito do
-- consultor, em vez de a fase virar sozinha na aprovação do último arquivo.
--
-- Antes: `fase_complete('imersao')` olhava só o estado calculado — todo slot
-- com arquivo tem versão aprovada (`v_docs_validated`). Aprovar o último
-- documento avançava a fase na hora, sem o consultor dizer "terminei".
-- Isso tira dele a chance de revisar o conjunto antes de fechar a etapa, e
-- torna qualquer aprovação equivocada num avanço de fase imediato.
--
-- Agora: além do estado calculado, exige `imersao_docs_validated_at`, o
-- espelho do consultor para `imersao_docs_confirmed_at` (que é do cliente):
--   * imersao_docs_confirmed_at  — cliente resolveu todos os slots;
--   * imersao_docs_validated_at  — consultor aprovou + pontuou tudo e fechou.
-- Quem estampa é `core-conclude-doc-validation`, que revalida server-side
-- (todo slot com arquivo aprovado E toda aprovação com ao menos uma nota —
-- o furo que 20260729120000 teve que limpar na mão).
--
-- Os dois critérios ficam: o timestamp diz "o consultor fechou", o calculado
-- diz "e continua verdade". Reabrir um documento depois de fechar derruba o
-- calculado E limpa o timestamp (`core-reopen-document`), então a etapa volta
-- a aparecer como pendente em vez de mentir que está concluída.
ALTER TABLE core.cycles
  ADD COLUMN IF NOT EXISTS imersao_docs_validated_at timestamptz;

COMMENT ON COLUMN core.cycles.imersao_docs_validated_at IS
  'Quando o consultor concluiu a validação dos documentos da Imersão (aprovou + pontuou todos). Espelho de imersao_docs_confirmed_at, que é do cliente. Estampado por core-conclude-doc-validation; limpo por core-reopen-document.';

-- Ciclos que já passaram da Imersão passaram pelo gate nas regras antigas.
-- Sem backfill, `fase_complete(ciclo, 'imersao')` viraria false pra eles
-- retroativamente — mentira, e o checklist da fase mostraria uma etapa
-- pendente numa fase já concluída. (O avanço só anda pra frente, então isso
-- não regrediria ninguém; é correção de histórico, não de estado.)
UPDATE core.cycles
   SET imersao_docs_validated_at = COALESCE(imersao_docs_confirmed_at, updated_at, now())
 WHERE current_fase IS DISTINCT FROM 'imersao'
   AND imersao_docs_validated_at IS NULL;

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
       AND v_docs_validated    -- todo arquivo enviado tem versão aprovada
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

-- Terceira vez que este trigger precisa ser alargado junto com um critério
-- novo (antes: advance_from_doc em 20260727130000, advance_from_meeting em
-- 20260729130000). Como o gate agora lê imersao_docs_validated_at, estampar
-- essa coluna tem que reavaliar a fase — senão o "concluir validação" não
-- avançaria nada e ficaria esperando um write não relacionado.
--
-- ATENÇÃO: aqui são DOIS lugares, não um. Alargar só o `UPDATE OF` do trigger
-- não basta — o corpo da função filtra as colunas DE NOVO num IF próprio, e
-- sem incluir a coluna nova ele engole o evento em silêncio (o botão
-- "concluir validação" estampava o timestamp e a fase não saía do lugar).
CREATE OR REPLACE FUNCTION core.trg_advance_from_cycle_flag()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.lideres_skipped IS DISTINCT FROM OLD.lideres_skipped
     OR NEW.imersao_docs_confirmed_at IS DISTINCT FROM OLD.imersao_docs_confirmed_at
     OR NEW.imersao_docs_validated_at IS DISTINCT FROM OLD.imersao_docs_validated_at THEN
    PERFORM core.advance_fase_if_complete(NEW.id);
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS advance_from_cycle_flag ON core.cycles;
CREATE TRIGGER advance_from_cycle_flag
  AFTER UPDATE OF lideres_skipped, imersao_docs_confirmed_at, imersao_docs_validated_at
  ON core.cycles
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_cycle_flag();
