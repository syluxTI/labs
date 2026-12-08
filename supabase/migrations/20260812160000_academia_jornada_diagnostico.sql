-- Academia do Gestor — Bloco 3a: jornada do aluno, boas-vindas e diagnóstico.
--
-- Ordem da jornada: boas-vindas → diagnóstico → devolutiva → trilha.
--
-- A etapa `devolutiva` já existe no enum, mas AINDA NÃO É GATE da trilha: o
-- agendamento é do Bloco 3b e depende de mover o pool de CS do schema `core`
-- para `shared` (FK entre schemas de produto é proibida). Hoje concluir o
-- diagnóstico avança direto para `trilha`. Quando a devolutiva existir, basta
-- `concluir_diagnostico` passar a parar em 'devolutiva'.
SET check_function_bodies = false;

-- ===========================================================================
-- 1. Etapa da jornada
-- ===========================================================================

DO $$ BEGIN
  CREATE TYPE academia.etapa AS ENUM
    ('boas_vindas', 'diagnostico', 'devolutiva', 'trilha', 'concluida');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE academia.matriculas
  ADD COLUMN IF NOT EXISTS etapa academia.etapa NOT NULL DEFAULT 'boas_vindas';

COMMENT ON COLUMN academia.matriculas.etapa IS
  'Onde o aluno está na jornada. Vive na matrícula (e não na empresa como o journey_status do Vanguard) porque na Academia quem percorre o curso é a PESSOA: dois sócios da mesma empresa avançam em ritmos diferentes.';

CREATE INDEX IF NOT EXISTS idx_academia_matriculas_etapa
  ON academia.matriculas (etapa) WHERE status = 'ativa';

-- ===========================================================================
-- 2. Boas-vindas
-- ===========================================================================

-- Os vídeos são dados, não código. No Vanguard os três passos estão hardcoded
-- em OnboardingTabs.tsx (ids do Panda, títulos e copy, com o JSX triplicado por
-- if/else), o que exige deploy para trocar um vídeo.
CREATE TABLE IF NOT EXISTS academia.boas_vindas_passos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title           text NOT NULL,
  subtitle        text,
  body            text,
  panda_video_url text NOT NULL,
  panda_video_id  text,
  thumbnail_url   text,
  order_index     integer NOT NULL DEFAULT 0,
  is_published    boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  created_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_boas_vindas_ordem
  ON academia.boas_vindas_passos (order_index);

DROP TRIGGER IF EXISTS trg_academia_bv_touch ON academia.boas_vindas_passos;
CREATE TRIGGER trg_academia_bv_touch BEFORE UPDATE ON academia.boas_vindas_passos
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();

CREATE TABLE IF NOT EXISTS academia.boas_vindas_progresso (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  passo_id     uuid NOT NULL REFERENCES academia.boas_vindas_passos(id) ON DELETE RESTRICT,
  matricula_id uuid NOT NULL REFERENCES academia.matriculas(id) ON DELETE RESTRICT,
  user_id      uuid NOT NULL,
  company_id   uuid NOT NULL,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_academia_bv_progresso UNIQUE (passo_id, matricula_id)
);

DROP TRIGGER IF EXISTS trg_academia_bv_progresso_denorm ON academia.boas_vindas_progresso;
CREATE TRIGGER trg_academia_bv_progresso_denorm BEFORE INSERT ON academia.boas_vindas_progresso
  FOR EACH ROW EXECUTE FUNCTION academia.fill_matricula_denorm();

-- ===========================================================================
-- 3. Diagnóstico empresarial
-- ===========================================================================

-- Sem tabela de "templates": a Academia tem UM diagnóstico. No Vanguard o
-- template existe e o cliente resolve por `slug = 'diagnostico-360'` hardcoded
-- no hook — um nível de indireção que nunca teve um segundo caso.
CREATE TABLE IF NOT EXISTS academia.diagnostico_blocos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title        text NOT NULL,
  slug         text NOT NULL UNIQUE,
  description  text,
  icon         text,
  order_index  integer NOT NULL DEFAULT 0,
  weight       numeric(3,2) NOT NULL DEFAULT 1.0,
  is_published boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_diag_bloco_ordem
  ON academia.diagnostico_blocos (order_index);

DROP TRIGGER IF EXISTS trg_academia_diag_bloco_touch ON academia.diagnostico_blocos;
CREATE TRIGGER trg_academia_diag_bloco_touch BEFORE UPDATE ON academia.diagnostico_blocos
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();

CREATE TABLE IF NOT EXISTS academia.diagnostico_perguntas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bloco_id    uuid NOT NULL REFERENCES academia.diagnostico_blocos(id) ON DELETE RESTRICT,
  text        text NOT NULL,
  description text,
  input_type  text NOT NULL,
  config      jsonb NOT NULL DEFAULT '{}'::jsonb,
  order_index integer NOT NULL DEFAULT 0,
  is_required boolean NOT NULL DEFAULT true,
  weight      numeric(3,2) NOT NULL DEFAULT 1.0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_academia_diag_pergunta_ordem UNIQUE (bloco_id, order_index) DEFERRABLE INITIALLY DEFERRED
);

COMMENT ON COLUMN academia.diagnostico_perguntas.input_type IS
  'Tipo do input, no vocabulário do banco (escala|texto|numero|moeda|percentual|escolha_unica|escolha_multipla|sim_nao|sim_nao_explicar|lista|funnel|jornada|ferramentas_area|mapeamento_areas). src/lib/academia/diagnostico-input.ts traduz para o vocabulário do QuestionCard.';

DROP TRIGGER IF EXISTS trg_academia_diag_pergunta_touch ON academia.diagnostico_perguntas;
CREATE TRIGGER trg_academia_diag_pergunta_touch BEFORE UPDATE ON academia.diagnostico_perguntas
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();

CREATE TABLE IF NOT EXISTS academia.diagnostico_sessoes (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matricula_id           uuid NOT NULL REFERENCES academia.matriculas(id) ON DELETE RESTRICT,
  user_id                uuid NOT NULL,
  company_id             uuid NOT NULL,
  status                 text NOT NULL DEFAULT 'em_andamento'
                         CHECK (status IN ('em_andamento', 'concluido')),
  current_bloco_id       uuid REFERENCES academia.diagnostico_blocos(id) ON DELETE SET NULL,
  current_question_index integer NOT NULL DEFAULT 0,
  overall_score          numeric(5,1),
  maturity_level         text,
  started_at             timestamptz NOT NULL DEFAULT now(),
  completed_at           timestamptz,
  metadata               jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- Uma sessão ATIVA por matrícula. No Vanguard a sessão é resolvida por
-- "a última criada da empresa", o que deixa a porta aberta para duplicatas.
CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_diag_sessao_ativa
  ON academia.diagnostico_sessoes (matricula_id) WHERE status = 'em_andamento';
CREATE INDEX IF NOT EXISTS idx_academia_diag_sessao_empresa
  ON academia.diagnostico_sessoes (company_id, completed_at DESC);

DROP TRIGGER IF EXISTS trg_academia_diag_sessao_denorm ON academia.diagnostico_sessoes;
CREATE TRIGGER trg_academia_diag_sessao_denorm BEFORE INSERT ON academia.diagnostico_sessoes
  FOR EACH ROW EXECUTE FUNCTION academia.fill_matricula_denorm();

CREATE TABLE IF NOT EXISTS academia.diagnostico_respostas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sessao_id   uuid NOT NULL REFERENCES academia.diagnostico_sessoes(id) ON DELETE RESTRICT,
  pergunta_id uuid NOT NULL REFERENCES academia.diagnostico_perguntas(id) ON DELETE RESTRICT,
  value       jsonb NOT NULL,
  raw_score   numeric(3,2),
  answered_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_academia_diag_resposta UNIQUE (sessao_id, pergunta_id)
);

CREATE INDEX IF NOT EXISTS idx_academia_diag_resposta_sessao
  ON academia.diagnostico_respostas (sessao_id);

-- Notas por bloco: é o que alimenta o plano de estudo da devolutiva (quais
-- áreas priorizar). O Vanguard tem a tabela equivalente e nunca a escreve.
CREATE TABLE IF NOT EXISTS academia.diagnostico_bloco_scores (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sessao_id      uuid NOT NULL REFERENCES academia.diagnostico_sessoes(id) ON DELETE RESTRICT,
  bloco_id       uuid NOT NULL REFERENCES academia.diagnostico_blocos(id) ON DELETE RESTRICT,
  raw_score      numeric(5,2),
  weighted_score numeric(5,2),
  maturity_level text,
  calculated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_academia_diag_bloco_score UNIQUE (sessao_id, bloco_id)
);

-- ===========================================================================
-- 4. RPCs — boas-vindas
-- ===========================================================================

CREATE OR REPLACE FUNCTION academia.confirmar_passo_boas_vindas(p_passo_id uuid)
 RETURNS academia.etapa
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid; v_faltando int; v_etapa academia.etapa; v_avancou int;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sem matrícula ativa na Academia';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM academia.boas_vindas_passos p
     WHERE p.id = p_passo_id AND p.is_published
  ) THEN
    RAISE EXCEPTION 'Passo não encontrado';
  END IF;

  INSERT INTO academia.boas_vindas_progresso (passo_id, matricula_id)
  VALUES (p_passo_id, v_matricula)
  ON CONFLICT (passo_id, matricula_id) DO NOTHING;

  SELECT count(*) INTO v_faltando
    FROM academia.boas_vindas_passos p
   WHERE p.is_published
     AND NOT EXISTS (
       SELECT 1 FROM academia.boas_vindas_progresso g
        WHERE g.passo_id = p.id AND g.matricula_id = v_matricula
     );

  -- Avança a etapa só quando não falta nenhum passo, e só a partir de
  -- 'boas_vindas' — reconfirmar um passo não pode rebobinar quem já avançou.
  -- O log sai só na transição real: sem o ROW_COUNT, reabrir as boas-vindas
  -- depois de avançar registraria a conclusão de novo.
  IF v_faltando = 0 THEN
    UPDATE academia.matriculas
       SET etapa = 'diagnostico'
     WHERE id = v_matricula AND etapa = 'boas_vindas';
    GET DIAGNOSTICS v_avancou = ROW_COUNT;
    IF v_avancou > 0 THEN
      PERFORM academia.log_evento(v_matricula, 'boas_vindas_concluidas', 'matriculas', v_matricula);
    END IF;
  END IF;

  SELECT m.etapa INTO v_etapa FROM academia.matriculas m WHERE m.id = v_matricula;
  RETURN v_etapa;
END;
$$;

-- ===========================================================================
-- 5. RPCs — diagnóstico
-- ===========================================================================

CREATE OR REPLACE FUNCTION academia.iniciar_diagnostico()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid; v_sessao uuid; v_etapa academia.etapa;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sem matrícula ativa na Academia';
  END IF;

  SELECT m.etapa INTO v_etapa FROM academia.matriculas m WHERE m.id = v_matricula;
  IF v_etapa = 'boas_vindas' THEN
    RAISE EXCEPTION 'Conclua as boas-vindas antes de começar o diagnóstico';
  END IF;

  -- Retoma a sessão em aberto em vez de criar outra.
  SELECT s.id INTO v_sessao FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = v_matricula AND s.status = 'em_andamento';
  IF v_sessao IS NOT NULL THEN RETURN v_sessao; END IF;

  -- Já concluiu antes: devolve a última para leitura, sem reabrir.
  SELECT s.id INTO v_sessao FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = v_matricula AND s.status = 'concluido'
   ORDER BY s.completed_at DESC LIMIT 1;
  IF v_sessao IS NOT NULL THEN RETURN v_sessao; END IF;

  INSERT INTO academia.diagnostico_sessoes (matricula_id) VALUES (v_matricula)
  RETURNING id INTO v_sessao;

  PERFORM academia.log_evento(v_matricula, 'diagnostico_iniciado', 'diagnostico_sessoes', v_sessao);
  RETURN v_sessao;
END;
$$;

CREATE OR REPLACE FUNCTION academia.salvar_resposta_diagnostico(
  p_pergunta_id uuid,
  p_value       jsonb,
  p_raw_score   numeric DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid; v_sessao uuid;
BEGIN
  v_matricula := academia.my_matricula_id();
  SELECT s.id INTO v_sessao FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = v_matricula AND s.status = 'em_andamento';
  IF v_sessao IS NULL THEN
    RAISE EXCEPTION 'Nenhum diagnóstico em andamento';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM academia.diagnostico_perguntas q WHERE q.id = p_pergunta_id AND q.is_active
  ) THEN
    RAISE EXCEPTION 'Pergunta não encontrada';
  END IF;

  -- UPSERT de verdade. O Vanguard faz select-then-update-or-insert por questão
  -- apesar de ter a mesma UNIQUE, o que abre corrida em digitação rápida.
  INSERT INTO academia.diagnostico_respostas (sessao_id, pergunta_id, value, raw_score)
  VALUES (v_sessao, p_pergunta_id, p_value, p_raw_score)
  ON CONFLICT (sessao_id, pergunta_id)
  DO UPDATE SET value = EXCLUDED.value,
                raw_score = EXCLUDED.raw_score,
                answered_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION academia.atualizar_posicao_diagnostico(
  p_bloco_id       uuid,
  p_question_index integer
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  UPDATE academia.diagnostico_sessoes s
     SET current_bloco_id = p_bloco_id, current_question_index = GREATEST(0, p_question_index)
   WHERE s.matricula_id = academia.my_matricula_id() AND s.status = 'em_andamento';
END;
$$;

-- Conclui, calcula as notas e avança a etapa. Idempotente: o WHERE por
-- status='em_andamento' faz a segunda chamada não ter efeito. No Vanguard o
-- auto-complete mora num useEffect sem guarda, e cada componente que monta o
-- hook pode dispará-lo.
-- As colunas de saída se chamam `sessao`/`score`/`nivel`, e NÃO `sessao_id`/
-- `overall_score`/`maturity_level`: nomes de RETURNS TABLE viram variáveis
-- PL/pgSQL e colidem com as colunas homônimas usadas no ON CONFLICT e no
-- UPDATE, quebrando a função com "column reference is ambiguous".
CREATE OR REPLACE FUNCTION academia.concluir_diagnostico()
 RETURNS TABLE (sessao uuid, score numeric, nivel text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid; v_sessao uuid; v_faltando int;
  v_media numeric; v_score numeric; v_nivel text;
BEGIN
  v_matricula := academia.my_matricula_id();
  SELECT s.id INTO v_sessao FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = v_matricula AND s.status = 'em_andamento';
  IF v_sessao IS NULL THEN
    RAISE EXCEPTION 'Nenhum diagnóstico em andamento';
  END IF;

  SELECT count(*) INTO v_faltando
    FROM academia.diagnostico_perguntas q
    JOIN academia.diagnostico_blocos b ON b.id = q.bloco_id
   WHERE q.is_active AND q.is_required AND b.is_published
     AND NOT EXISTS (
       SELECT 1 FROM academia.diagnostico_respostas r
        WHERE r.sessao_id = v_sessao AND r.pergunta_id = q.id
          AND r.value IS NOT NULL AND jsonb_typeof(r.value) <> 'null'
     );
  IF v_faltando > 0 THEN
    RAISE EXCEPTION 'Ainda faltam % pergunta(s) obrigatória(s)', v_faltando;
  END IF;

  -- Nota por bloco: média dos raw_score (escala 1–5) normalizada para 0–100.
  -- Perguntas sem raw_score (texto, lista...) não entram na conta.
  INSERT INTO academia.diagnostico_bloco_scores (sessao_id, bloco_id, raw_score, weighted_score, maturity_level)
  SELECT v_sessao, b.id,
         round(avg(r.raw_score), 2),
         round(((avg(r.raw_score) - 1) / 4) * 100, 2),
         CASE
           WHEN ((avg(r.raw_score) - 1) / 4) * 100 >= 80 THEN 'otimizado'
           WHEN ((avg(r.raw_score) - 1) / 4) * 100 >= 60 THEN 'gerenciado'
           WHEN ((avg(r.raw_score) - 1) / 4) * 100 >= 40 THEN 'definido'
           WHEN ((avg(r.raw_score) - 1) / 4) * 100 >= 20 THEN 'repetivel'
           ELSE 'inicial'
         END
    FROM academia.diagnostico_blocos b
    JOIN academia.diagnostico_perguntas q ON q.bloco_id = b.id AND q.is_active
    JOIN academia.diagnostico_respostas r ON r.pergunta_id = q.id AND r.sessao_id = v_sessao
   WHERE b.is_published AND r.raw_score IS NOT NULL
   GROUP BY b.id
  ON CONFLICT (sessao_id, bloco_id) DO UPDATE
     SET raw_score = EXCLUDED.raw_score,
         weighted_score = EXCLUDED.weighted_score,
         maturity_level = EXCLUDED.maturity_level,
         calculated_at = now();

  SELECT avg(r.raw_score) INTO v_media
    FROM academia.diagnostico_respostas r
   WHERE r.sessao_id = v_sessao AND r.raw_score IS NOT NULL;

  IF v_media IS NULL THEN
    v_score := NULL; v_nivel := NULL;
  ELSE
    v_score := round(((v_media - 1) / 4) * 100, 1);
    v_nivel := CASE
                 WHEN v_score >= 80 THEN 'otimizado'
                 WHEN v_score >= 60 THEN 'gerenciado'
                 WHEN v_score >= 40 THEN 'definido'
                 WHEN v_score >= 20 THEN 'repetivel'
                 ELSE 'inicial'
               END;
  END IF;

  UPDATE academia.diagnostico_sessoes
     SET status = 'concluido', completed_at = now(),
         overall_score = v_score, maturity_level = v_nivel
   WHERE id = v_sessao;

  -- Bloco 3b: parar em 'devolutiva' e só ir para 'trilha' depois da reunião.
  UPDATE academia.matriculas
     SET etapa = 'trilha'
   WHERE id = v_matricula AND etapa IN ('boas_vindas', 'diagnostico');

  PERFORM academia.log_evento(v_matricula, 'diagnostico_concluido', 'diagnostico_sessoes', v_sessao,
                              jsonb_build_object('score', v_score, 'nivel', v_nivel));

  RETURN QUERY SELECT v_sessao, v_score, v_nivel;
END;
$$;

-- Suporte: destravar um aluno preso numa etapa (ou devolvê-lo a uma anterior).
CREATE OR REPLACE FUNCTION academia.admin_set_etapa(p_matricula_id uuid, p_etapa academia.etapa)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode mudar a etapa de um aluno';
  END IF;
  UPDATE academia.matriculas SET etapa = p_etapa WHERE id = p_matricula_id;
  PERFORM academia.log_evento(p_matricula_id, 'etapa_alterada_pelo_admin', 'matriculas', p_matricula_id,
                              jsonb_build_object('etapa', p_etapa));
END;
$$;

-- Reordenação (duas fases, mesma razão das aulas).
CREATE OR REPLACE FUNCTION academia.reorder_boas_vindas(p_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar as boas-vindas';
  END IF;

  UPDATE academia.boas_vindas_passos p SET order_index = (-t.ord)::integer
    FROM unnest(p_ids) WITH ORDINALITY AS t(pid, ord) WHERE p.id = t.pid;

  UPDATE academia.boas_vindas_passos p SET order_index = (t.ord - 1)::integer, updated_at = now()
    FROM unnest(p_ids) WITH ORDINALITY AS t(pid, ord) WHERE p.id = t.pid;
END;
$$;

CREATE OR REPLACE FUNCTION academia.reorder_diagnostico_perguntas(p_bloco_id uuid, p_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar perguntas';
  END IF;

  UPDATE academia.diagnostico_perguntas q SET order_index = (-t.ord)::integer
    FROM unnest(p_ids) WITH ORDINALITY AS t(qid, ord)
   WHERE q.id = t.qid AND q.bloco_id = p_bloco_id;

  UPDATE academia.diagnostico_perguntas q SET order_index = (t.ord - 1)::integer, updated_at = now()
    FROM unnest(p_ids) WITH ORDINALITY AS t(qid, ord)
   WHERE q.id = t.qid AND q.bloco_id = p_bloco_id;
END;
$$;

CREATE OR REPLACE FUNCTION academia.reorder_diagnostico_blocos(p_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar blocos';
  END IF;

  UPDATE academia.diagnostico_blocos b SET order_index = (-t.ord)::integer
    FROM unnest(p_ids) WITH ORDINALITY AS t(bid, ord) WHERE b.id = t.bid;

  UPDATE academia.diagnostico_blocos b SET order_index = (t.ord - 1)::integer, updated_at = now()
    FROM unnest(p_ids) WITH ORDINALITY AS t(bid, ord) WHERE b.id = t.bid;
END;
$$;

-- ===========================================================================
-- 6. RLS
-- ===========================================================================

ALTER TABLE academia.boas_vindas_passos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.boas_vindas_progresso     ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.diagnostico_blocos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.diagnostico_perguntas     ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.diagnostico_sessoes       ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.diagnostico_respostas     ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.diagnostico_bloco_scores  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS academia_bv_read ON academia.boas_vindas_passos;
CREATE POLICY academia_bv_read ON academia.boas_vindas_passos FOR SELECT TO authenticated
  USING (academia.is_admin() OR (academia.has_access() AND is_published));
DROP POLICY IF EXISTS academia_bv_write ON academia.boas_vindas_passos;
CREATE POLICY academia_bv_write ON academia.boas_vindas_passos FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

DROP POLICY IF EXISTS academia_bv_progresso_read ON academia.boas_vindas_progresso;
CREATE POLICY academia_bv_progresso_read ON academia.boas_vindas_progresso FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_admin());

DROP POLICY IF EXISTS academia_diag_bloco_read ON academia.diagnostico_blocos;
CREATE POLICY academia_diag_bloco_read ON academia.diagnostico_blocos FOR SELECT TO authenticated
  USING (academia.is_admin() OR (academia.has_access() AND is_published));
DROP POLICY IF EXISTS academia_diag_bloco_write ON academia.diagnostico_blocos;
CREATE POLICY academia_diag_bloco_write ON academia.diagnostico_blocos FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

-- Diferente das questões de PROVA (que são só-admin porque carregam gabarito),
-- as perguntas do diagnóstico não têm resposta certa — o aluno lê direto.
DROP POLICY IF EXISTS academia_diag_pergunta_read ON academia.diagnostico_perguntas;
CREATE POLICY academia_diag_pergunta_read ON academia.diagnostico_perguntas FOR SELECT TO authenticated
  USING (academia.is_admin() OR (academia.has_access() AND is_active));
DROP POLICY IF EXISTS academia_diag_pergunta_write ON academia.diagnostico_perguntas;
CREATE POLICY academia_diag_pergunta_write ON academia.diagnostico_perguntas FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

DROP POLICY IF EXISTS academia_diag_sessao_read ON academia.diagnostico_sessoes;
CREATE POLICY academia_diag_sessao_read ON academia.diagnostico_sessoes FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_admin());

DROP POLICY IF EXISTS academia_diag_resposta_read ON academia.diagnostico_respostas;
CREATE POLICY academia_diag_resposta_read ON academia.diagnostico_respostas FOR SELECT TO authenticated
  USING (
    academia.is_admin()
    OR EXISTS (
      SELECT 1 FROM academia.diagnostico_sessoes s
       WHERE s.id = academia.diagnostico_respostas.sessao_id
         AND s.matricula_id = academia.my_matricula_id()
    )
  );

DROP POLICY IF EXISTS academia_diag_score_read ON academia.diagnostico_bloco_scores;
CREATE POLICY academia_diag_score_read ON academia.diagnostico_bloco_scores FOR SELECT TO authenticated
  USING (
    academia.is_admin()
    OR EXISTS (
      SELECT 1 FROM academia.diagnostico_sessoes s
       WHERE s.id = academia.diagnostico_bloco_scores.sessao_id
         AND s.matricula_id = academia.my_matricula_id()
    )
  );

GRANT ALL ON TABLE academia.boas_vindas_passos, academia.boas_vindas_progresso,
                   academia.diagnostico_blocos, academia.diagnostico_perguntas,
                   academia.diagnostico_sessoes, academia.diagnostico_respostas,
                   academia.diagnostico_bloco_scores
  TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION academia.confirmar_passo_boas_vindas(uuid),
                          academia.iniciar_diagnostico(),
                          academia.salvar_resposta_diagnostico(uuid, jsonb, numeric),
                          academia.atualizar_posicao_diagnostico(uuid, integer),
                          academia.concluir_diagnostico(),
                          academia.admin_set_etapa(uuid, academia.etapa),
                          academia.reorder_boas_vindas(uuid[]),
                          academia.reorder_diagnostico_blocos(uuid[]),
                          academia.reorder_diagnostico_perguntas(uuid, uuid[])
  TO authenticated, service_role;
