-- CORE: auto-advance de current_fase + flag "Não tenho líder" (BRL-8)
--
-- Quando o cliente cumpre todos os critérios da fase atual, current_fase
-- avança automaticamente pra próxima via trigger no DB. Sem botão
-- "Avançar" pra ele clicar.
--
-- Critérios por fase (confirmado com produto):
--   imersao → diagnostico:
--     - termo_alinhamento signed
--     - meeting.entrevista_dono.status='completed'
--     - >=1 leader_contacts OU cycle.lideres_skipped=true
--     - todos os REQUIRED_SLOT_IDS uploaded em onboarding_documents
--   diagnostico → priorizacao:
--     - checklist_maturidade signed + diagnostico_estrutural signed
--   priorizacao → arquitetura: mapa_decisao signed
--   arquitetura → execucao_guiada: plano_16_semanas signed
--   execucao_guiada → controle: checkpoint_mes3 signed
--   controle → consolidacao: relatorio_evolucao_report signed
--   consolidacao → done: relatorio_final_report signed →
--                        engagement.status='completed'
--
-- Triggers ficam em artifacts, meetings, leader_contacts,
-- onboarding_documents, e cycles (em lideres_skipped). Cada um chama
-- advance_fase_if_complete(cycle_id) com SECURITY DEFINER pra contornar
-- RLS na escrita do current_fase.

-- =========================================================================
-- 1. Flag "Não tenho líder"
-- =========================================================================

ALTER TABLE core.cycles
  ADD COLUMN IF NOT EXISTS lideres_skipped BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN core.cycles.lideres_skipped IS
  'Cliente marcou que ainda não tem líder pra adicionar — a etapa "Líderes" da Imersão é tratada como concluída pra fins de avanço de fase. Volta automaticamente pra false se um líder for inserido depois (via trigger em leader_contacts).';

-- =========================================================================
-- 2. Função: critérios por fase
-- =========================================================================

CREATE OR REPLACE FUNCTION core.fase_complete(
  p_cycle_id uuid,
  p_fase text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = core, public, pg_temp
AS $$
DECLARE
  v_engagement_id     uuid;
  v_lideres_skipped   boolean;
  v_termo_signed      boolean;
  v_entrevista_done   boolean;
  v_has_leader        boolean;
  v_docs_count        int;
  v_required_count    constant int := 4; -- fluxo_de_caixa + balanco + dre + contratos_pj_clt
BEGIN
  SELECT engagement_id, lideres_skipped
    INTO v_engagement_id, v_lideres_skipped
    FROM core.cycles WHERE id = p_cycle_id;
  IF v_engagement_id IS NULL THEN RETURN false; END IF;

  IF p_fase = 'imersao' THEN
    SELECT EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id
        AND artifact_type = 'termo_alinhamento'
        AND status = 'signed'
    ) INTO v_termo_signed;

    SELECT EXISTS(
      SELECT 1 FROM core.meetings
      WHERE cycle_id = p_cycle_id
        AND kind = 'entrevista_dono'
        AND status = 'completed'
    ) INTO v_entrevista_done;

    SELECT EXISTS(
      SELECT 1 FROM core.leader_contacts
      WHERE engagement_id = v_engagement_id
    ) INTO v_has_leader;

    -- Documentos obrigatórios: a lista espelha REQUIRED_SLOT_IDS de
    -- src/data/core/onboarding-documents.ts (mantém em sync se mudar).
    SELECT count(*) INTO v_docs_count
      FROM core.onboarding_documents
      WHERE engagement_id = v_engagement_id
        AND slot IN (
          'fluxo_de_caixa',
          'balanco',
          'dre',
          'contratos_pj_clt'
        );

    RETURN v_termo_signed
       AND v_entrevista_done
       AND (v_has_leader OR v_lideres_skipped)
       AND v_docs_count >= v_required_count;

  ELSIF p_fase = 'diagnostico' THEN
    RETURN EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id
        AND artifact_type = 'checklist_maturidade'
        AND status = 'signed'
    ) AND EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id
        AND artifact_type = 'diagnostico_estrutural'
        AND status = 'signed'
    );

  ELSIF p_fase = 'priorizacao' THEN
    RETURN EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id
        AND artifact_type = 'mapa_decisao'
        AND status = 'signed'
    );

  ELSIF p_fase = 'arquitetura' THEN
    RETURN EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id
        AND artifact_type = 'plano_16_semanas'
        AND status = 'signed'
    );

  ELSIF p_fase = 'execucao_guiada' THEN
    RETURN EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id
        AND artifact_type = 'checkpoint_mes3'
        AND status = 'signed'
    );

  ELSIF p_fase = 'controle' THEN
    RETURN EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id
        AND artifact_type = 'relatorio_evolucao_report'
        AND status = 'signed'
    );

  ELSIF p_fase = 'consolidacao' THEN
    RETURN EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id
        AND artifact_type = 'relatorio_final_report'
        AND status = 'signed'
    );

  ELSE
    RETURN false;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION core.fase_complete(uuid, text) TO authenticated;

COMMENT ON FUNCTION core.fase_complete(uuid, text) IS
  'Checa se o cycle cumpre todos os critérios pra fechar a fase informada. SECURITY DEFINER pra ler tabelas independente de RLS.';

-- =========================================================================
-- 3. Função: avança current_fase se a fase atual estiver completa
-- =========================================================================

CREATE OR REPLACE FUNCTION core.advance_fase_if_complete(p_cycle_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, public, pg_temp
AS $$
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
    WHEN 'execucao_guiada' THEN 'controle'
    WHEN 'controle' THEN 'consolidacao'
    WHEN 'consolidacao' THEN NULL -- fim da jornada
    ELSE NULL
  END;

  IF v_next IS NULL THEN
    -- Consolidação completa → marca engagement como done. Não tenta
    -- recursar (não há fase 8).
    UPDATE core.engagements
       SET status = 'completed', completed_at = now()
     WHERE id = v_eng_id AND status <> 'completed';
    RETURN;
  END IF;

  UPDATE core.cycles SET current_fase = v_next WHERE id = p_cycle_id;
  -- Cascata: se a próxima fase também já estiver completa (caso raro,
  -- e.g. backfill), avança de novo.
  PERFORM core.advance_fase_if_complete(p_cycle_id);
END;
$$;

GRANT EXECUTE ON FUNCTION core.advance_fase_if_complete(uuid) TO authenticated;

COMMENT ON FUNCTION core.advance_fase_if_complete(uuid) IS
  'Avança core.cycles.current_fase pra próxima fase se a atual cumpre todos os critérios. Cascata: se a próxima também estiver completa, avança de novo. Quando termina a consolidação, marca engagement.status=completed.';

-- =========================================================================
-- 4. Triggers nas tabelas-fonte
-- =========================================================================

-- 4.1 artifacts (assinatura ou criação)
CREATE OR REPLACE FUNCTION core.trg_advance_from_artifact()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, public, pg_temp
AS $$
BEGIN
  IF NEW.cycle_id IS NOT NULL AND NEW.status = 'signed' THEN
    PERFORM core.advance_fase_if_complete(NEW.cycle_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS advance_from_artifact ON core.artifacts;
CREATE TRIGGER advance_from_artifact
  AFTER INSERT OR UPDATE OF status ON core.artifacts
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_artifact();

-- 4.2 meetings (entrevista do dono completed)
CREATE OR REPLACE FUNCTION core.trg_advance_from_meeting()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, public, pg_temp
AS $$
BEGIN
  IF NEW.cycle_id IS NOT NULL THEN
    PERFORM core.advance_fase_if_complete(NEW.cycle_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS advance_from_meeting ON core.meetings;
CREATE TRIGGER advance_from_meeting
  AFTER INSERT OR UPDATE OF status ON core.meetings
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_meeting();

-- 4.3 leader_contacts (cadastro de líder → também limpa lideres_skipped)
CREATE OR REPLACE FUNCTION core.trg_advance_from_leader()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, public, pg_temp
AS $$
DECLARE
  v_active_cycle uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE core.cycles SET lideres_skipped = false
     WHERE engagement_id = NEW.engagement_id
       AND status = 'active'
       AND lideres_skipped = true;
    SELECT id INTO v_active_cycle
      FROM core.cycles
     WHERE engagement_id = NEW.engagement_id AND status = 'active'
     LIMIT 1;
    IF v_active_cycle IS NOT NULL THEN
      PERFORM core.advance_fase_if_complete(v_active_cycle);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS advance_from_leader ON core.leader_contacts;
CREATE TRIGGER advance_from_leader
  AFTER INSERT ON core.leader_contacts
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_leader();

-- 4.4 onboarding_documents (upload de documento obrigatório)
CREATE OR REPLACE FUNCTION core.trg_advance_from_doc()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, public, pg_temp
AS $$
DECLARE
  v_active_cycle uuid;
BEGIN
  SELECT id INTO v_active_cycle
    FROM core.cycles
   WHERE engagement_id = NEW.engagement_id AND status = 'active'
   LIMIT 1;
  IF v_active_cycle IS NOT NULL THEN
    PERFORM core.advance_fase_if_complete(v_active_cycle);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS advance_from_doc ON core.onboarding_documents;
CREATE TRIGGER advance_from_doc
  AFTER INSERT ON core.onboarding_documents
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_doc();

-- 4.5 cycles (flag lideres_skipped mudou)
CREATE OR REPLACE FUNCTION core.trg_advance_from_cycle_flag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = core, public, pg_temp
AS $$
BEGIN
  IF NEW.lideres_skipped IS DISTINCT FROM OLD.lideres_skipped THEN
    PERFORM core.advance_fase_if_complete(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS advance_from_cycle_flag ON core.cycles;
CREATE TRIGGER advance_from_cycle_flag
  AFTER UPDATE OF lideres_skipped ON core.cycles
  FOR EACH ROW EXECUTE FUNCTION core.trg_advance_from_cycle_flag();

-- =========================================================================
-- 5. Backfill: cycles existentes que já cumpriram critérios mas ficaram
-- presos na fase atual avançam agora.
-- =========================================================================

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT id FROM core.cycles WHERE status = 'active' LOOP
    PERFORM core.advance_fase_if_complete(r.id);
  END LOOP;
END $$;
