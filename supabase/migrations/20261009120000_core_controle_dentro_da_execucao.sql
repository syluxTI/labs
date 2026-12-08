-- O Controle deixa de ser fase própria e vira sub-fase da Execução Guiada;
-- a Consolidação passa a ser a fase 6. O Checkpoint do Mês 3 sai do produto.
--
-- Decisão de produto (out/2026): a jornada CORE passa de 7 para 6 fases.
-- O Controle (dashboard de KPIs, Relatório de Evolução, Registro de Reuniões)
-- continua existindo, mas dentro da Execução Guiada — as medições quinzenais
-- acompanham o plano desde o início, não depois dele.
--
-- O que muda:
--   1. Gate da Execução Guiada: era o checkpoint_mes3 assinado; passa a ser a
--      conclusão marcada pelo consultor (cycles.execucao_concluida_at, botão
--      "Concluir Execução Guiada" no console). NÃO é o Relatório de Evolução:
--      ele é mensal e um só por ciclo — a primeira aprovação (mês 1) jogaria o
--      ciclo para a Consolidação com o plano de 16 semanas rodando.
--   2. advance_fase_if_complete: execucao_guiada → consolidacao.
--   3. Dados: ciclos parados em 'controle' voltam para 'execucao_guiada' e os
--      artefatos com fase='controle' (Relatório de Evolução, Registro de
--      Reuniões) passam para 'execucao_guiada'. O updated_at dessas linhas é
--      preservado (é a data que as telas mostram).
--   4. Os CHECKs de cycles.current_fase e artifacts.fase deixam de aceitar
--      'controle'.
--   5. Só o time interno marca a conclusão: o dono tem UPDATE em core.cycles
--      pela RLS ("owner update"), então um trigger de guarda recusa a mudança
--      vinda de quem não é staff, só aceita com o ciclo na Execução e carimba
--      quem concluiu (execucao_concluida_by).
--
-- Checkpoints já assinados (artifact_type='checkpoint_mes3') ficam no banco
-- como histórico; nada mais os lê nem os escreve.
--
-- ⚠️ Deploy junto com a edge function generate-core-relatorio-evolucao, que
-- passa a gravar fase='execucao_guiada' — a versão antiga grava 'controle',
-- que o CHECK novo recusa.
--
-- Espelhado em `src/lib/core-methodology.ts` (FASES_ORDEM),
-- `src/data/core/fase-quests.ts` e `src/lib/core/proximo-passo.ts` — os
-- lugares precisam andar juntos.

-- 1. Dados ------------------------------------------------------------------

ALTER TABLE core.cycles DISABLE TRIGGER set_updated_at_core_cycles;
ALTER TABLE core.artifacts DISABLE TRIGGER set_updated_at_core_artifacts;

UPDATE core.cycles
   SET current_fase = 'execucao_guiada'
 WHERE current_fase = 'controle';

UPDATE core.artifacts
   SET fase = 'execucao_guiada'
 WHERE fase = 'controle';

ALTER TABLE core.cycles ENABLE TRIGGER set_updated_at_core_cycles;
ALTER TABLE core.artifacts ENABLE TRIGGER set_updated_at_core_artifacts;

-- 2. CHECKs sem 'controle' --------------------------------------------------

ALTER TABLE core.cycles DROP CONSTRAINT cycles_current_fase_check;
ALTER TABLE core.cycles ADD CONSTRAINT cycles_current_fase_check
  CHECK (current_fase = ANY (ARRAY['imersao', 'diagnostico', 'priorizacao', 'arquitetura', 'execucao_guiada', 'consolidacao']));

ALTER TABLE core.artifacts DROP CONSTRAINT artifacts_fase_check;
ALTER TABLE core.artifacts ADD CONSTRAINT artifacts_fase_check
  CHECK (fase = ANY (ARRAY['imersao', 'diagnostico', 'priorizacao', 'arquitetura', 'execucao_guiada', 'consolidacao']));

-- 3. Conclusão da Execução Guiada pelo consultor ---------------------------

ALTER TABLE core.cycles
  ADD COLUMN IF NOT EXISTS execucao_concluida_at timestamptz,
  ADD COLUMN IF NOT EXISTS execucao_concluida_by uuid REFERENCES auth.users(id);

COMMENT ON COLUMN core.cycles.execucao_concluida_at IS
  'Quando o consultor concluiu a Execução Guiada (com o Controle dentro). É o gate que avança o ciclo para a Consolidação. Só staff grava (trigger guard_execucao_concluida).';
COMMENT ON COLUMN core.cycles.execucao_concluida_by IS
  'Quem concluiu a Execução Guiada — carimbado pelo trigger guard_execucao_concluida.';

CREATE OR REPLACE FUNCTION core.trg_guard_execucao_concluida()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.execucao_concluida_at IS NOT DISTINCT FROM OLD.execucao_concluida_at THEN
    RETURN NEW;
  END IF;

  -- auth.uid() nulo = service role / migrations, que passam direto.
  IF auth.uid() IS NOT NULL AND NOT public.is_internal_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Só a equipe BRL pode concluir a Execução Guiada.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.execucao_concluida_at IS NOT NULL AND OLD.current_fase <> 'execucao_guiada' THEN
    RAISE EXCEPTION 'O ciclo não está na Execução Guiada.';
  END IF;

  NEW.execucao_concluida_by := CASE
    WHEN NEW.execucao_concluida_at IS NULL THEN NULL
    ELSE auth.uid()
  END;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS guard_execucao_concluida ON core.cycles;
CREATE TRIGGER guard_execucao_concluida
  BEFORE UPDATE OF execucao_concluida_at
  ON core.cycles
  FOR EACH ROW EXECUTE FUNCTION core.trg_guard_execucao_concluida();

-- Gravar a conclusão reavalia o avanço na hora (mesmo trigger dos outros
-- marcadores do ciclo).
CREATE OR REPLACE FUNCTION core.trg_advance_from_cycle_flag()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.lideres_skipped IS DISTINCT FROM OLD.lideres_skipped
     OR NEW.imersao_docs_confirmed_at IS DISTINCT FROM OLD.imersao_docs_confirmed_at
     OR NEW.imersao_docs_validated_at IS DISTINCT FROM OLD.imersao_docs_validated_at
     OR NEW.execucao_concluida_at IS DISTINCT FROM OLD.execucao_concluida_at THEN
    PERFORM core.advance_fase_if_complete(NEW.id);
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS advance_from_cycle_flag ON core.cycles;
CREATE TRIGGER advance_from_cycle_flag
  AFTER UPDATE OF lideres_skipped, imersao_docs_confirmed_at, imersao_docs_validated_at, execucao_concluida_at
  ON core.cycles
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_cycle_flag();

-- 4. Gate da Execução Guiada = conclusão do consultor -----------------------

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
    -- O Controle é sub-fase da Execução; o consultor conclui a fase quando o
    -- plano termina. O Checkpoint do Mês 3 saiu do produto.
    RETURN EXISTS(SELECT 1 FROM core.cycles WHERE id = p_cycle_id AND execucao_concluida_at IS NOT NULL);

  ELSIF p_fase = 'consolidacao' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'relatorio_final_report' AND status = 'signed');

  ELSE
    RETURN false;
  END IF;
END;
$function$;

COMMENT ON FUNCTION core.fase_complete(uuid, text) IS
  'Checa se o cycle cumpre todos os critérios pra fechar a fase informada. Execução Guiada (com o Controle dentro) fecha quando o consultor marca a conclusão (cycles.execucao_concluida_at) — o Checkpoint do Mês 3 saiu (out/2026).';

-- 5. Sequência de 6 fases ----------------------------------------------------

CREATE OR REPLACE FUNCTION core.advance_fase_if_complete(p_cycle_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'core', 'public', 'pg_temp'
AS $function$
DECLARE
  v_current text;
  v_next    text;
  v_eng_id  uuid;
BEGIN
  SELECT current_fase, engagement_id INTO v_current, v_eng_id
    FROM core.cycles WHERE id = p_cycle_id;
  IF v_current IS NULL THEN RETURN; END IF;

  IF NOT core.fase_complete(p_cycle_id, v_current) THEN RETURN; END IF;

  v_next := CASE v_current
    WHEN 'imersao' THEN 'diagnostico'
    WHEN 'diagnostico' THEN 'priorizacao'
    WHEN 'priorizacao' THEN 'arquitetura'
    WHEN 'arquitetura' THEN 'execucao_guiada'
    WHEN 'execucao_guiada' THEN 'consolidacao'
    WHEN 'consolidacao' THEN NULL
    ELSE NULL
  END;

  IF v_next IS NULL THEN
    UPDATE core.engagements
       SET status = 'completed', completed_at = now()
     WHERE id = v_eng_id AND status <> 'completed';
    RETURN;
  END IF;

  UPDATE core.cycles SET current_fase = v_next WHERE id = p_cycle_id;
  PERFORM core.advance_fase_if_complete(p_cycle_id);
END;
$function$;

COMMENT ON FUNCTION core.advance_fase_if_complete(uuid) IS
  'Avança core.cycles.current_fase pra próxima fase se a atual cumpre todos os critérios. Cascata. Sequência de 6 fases (o Controle é sub-fase da Execução Guiada). Quando termina a consolidação, marca engagement.status=completed.';
