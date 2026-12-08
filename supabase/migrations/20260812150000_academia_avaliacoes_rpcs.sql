-- Academia do Gestor — Bloco 2: motor de avaliação.
--
-- As tabelas (avaliacoes/questoes/tentativas/respostas) já existem, criadas
-- vazias em 20260812140002. Aqui entram as RPCs que as fazem funcionar e o gate
-- que liga o exercício ao bloqueio sequencial.
--
-- Princípio: a correção acontece SÓ no servidor. `academia.questoes` é só-admin
-- justamente para o gabarito nunca chegar ao browser (o aluno lê a view
-- `questoes_publicas`, sem as chaves sensíveis). Se a correção fosse no
-- cliente, a policy não valeria de nada.
SET check_function_bodies = false;

-- ===========================================================================
-- 1. Auto-correção
-- ===========================================================================

-- Regra única: `config.answer` presente ⇒ auto-corrigível. Ausente ⇒ devolve
-- NULL em is_correct, e a tentativa fica pendente de correção humana (ou vale
-- participação, quando a avaliação não tem nota de corte).
--
-- Devolve (is_correct, points_awarded). points_awarded respeita crédito parcial
-- em checkbox; nos demais é tudo-ou-nada.
CREATE OR REPLACE FUNCTION academia._corrigir(
  p_input_type text,
  p_config     jsonb,
  p_points     numeric,
  p_value      jsonb
) RETURNS TABLE (is_correct boolean, points_awarded numeric)
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_temp'
AS $$
DECLARE
  v_answer     jsonb := p_config -> 'answer';
  v_esperadas  text[];
  v_marcadas   text[];
  v_acertos    int;
  v_erros      int;
  v_tolerancia numeric;
  v_frac       numeric;
BEGIN
  -- Sem gabarito: correção manual.
  IF v_answer IS NULL OR jsonb_typeof(v_answer) = 'null' THEN
    RETURN QUERY SELECT NULL::boolean, NULL::numeric;
    RETURN;
  END IF;

  IF p_value IS NULL OR jsonb_typeof(p_value) = 'null' THEN
    RETURN QUERY SELECT false, 0::numeric;
    RETURN;
  END IF;

  IF p_input_type = 'checkbox' THEN
    -- Conjuntos: ordem não importa.
    SELECT array_agg(x ORDER BY x) INTO v_esperadas
      FROM jsonb_array_elements_text(v_answer) x;
    SELECT array_agg(x ORDER BY x) INTO v_marcadas
      FROM jsonb_array_elements_text(
             CASE WHEN jsonb_typeof(p_value) = 'array' THEN p_value ELSE jsonb_build_array(p_value) END
           ) x;
    v_esperadas := COALESCE(v_esperadas, '{}');
    v_marcadas  := COALESCE(v_marcadas, '{}');

    SELECT count(*) INTO v_acertos
      FROM unnest(v_marcadas) m WHERE m = ANY(v_esperadas);
    SELECT count(*) INTO v_erros
      FROM unnest(v_marcadas) m WHERE NOT (m = ANY(v_esperadas));

    IF v_marcadas = v_esperadas THEN
      RETURN QUERY SELECT true, p_points;
    ELSIF COALESCE((p_config ->> 'partial_credit')::boolean, false)
          AND array_length(v_esperadas, 1) > 0 THEN
      -- Crédito parcial penaliza marcação errada, e nunca fica negativo:
      -- marcar tudo não pode valer mais que acertar o subconjunto certo.
      v_frac := GREATEST(0, (v_acertos - v_erros)::numeric / array_length(v_esperadas, 1));
      RETURN QUERY SELECT false, round(p_points * v_frac, 2);
    ELSE
      RETURN QUERY SELECT false, 0::numeric;
    END IF;
    RETURN;
  END IF;

  IF p_input_type = 'numero' THEN
    v_tolerancia := COALESCE((p_config ->> 'tolerance')::numeric, 0);
    IF abs((p_value #>> '{}')::numeric - (v_answer #>> '{}')::numeric) <= v_tolerancia THEN
      RETURN QUERY SELECT true, p_points;
    ELSE
      RETURN QUERY SELECT false, 0::numeric;
    END IF;
    RETURN;
  END IF;

  IF p_input_type = 'ordenar' THEN
    -- Aqui a ordem É a resposta: comparação direta do array.
    IF p_value = v_answer THEN
      RETURN QUERY SELECT true, p_points;
    ELSE
      RETURN QUERY SELECT false, 0::numeric;
    END IF;
    RETURN;
  END IF;

  -- radio, escala, rating e demais escalares: igualdade textual, sem depender
  -- de o front mandar `"a"` (jsonb string) ou `a` (texto cru).
  IF (p_value #>> '{}') IS NOT DISTINCT FROM (v_answer #>> '{}') THEN
    RETURN QUERY SELECT true, p_points;
  ELSE
    RETURN QUERY SELECT false, 0::numeric;
  END IF;
END;
$$;

COMMENT ON FUNCTION academia._corrigir IS
  'Correção automática de uma resposta. is_correct NULL = precisa de humano. Só é chamada de dentro de SECURITY DEFINER — o gabarito nunca sai daqui.';

-- ===========================================================================
-- 2. Ciclo da tentativa
-- ===========================================================================

CREATE OR REPLACE FUNCTION academia.start_tentativa(p_avaliacao_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_av        record;
  v_usadas    int;
  v_aberta    uuid;
  v_numero    int;
  v_id        uuid;
  v_snapshot  jsonb;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sem matrícula ativa na Academia';
  END IF;

  SELECT * INTO v_av FROM academia.avaliacoes a WHERE a.id = p_avaliacao_id;
  IF v_av IS NULL OR NOT v_av.is_published THEN
    RAISE EXCEPTION 'Avaliação não encontrada ou não publicada';
  END IF;

  -- Exercício de aula herda o bloqueio sequencial da própria aula.
  IF v_av.scope = 'aula' AND NOT academia.is_aula_unlocked(v_av.aula_id, v_matricula) THEN
    RAISE EXCEPTION 'Aula bloqueada: conclua as anteriores primeiro';
  END IF;

  -- Retomar em vez de duplicar: fechar a aba não deve queimar uma tentativa.
  SELECT t.id INTO v_aberta FROM academia.tentativas t
   WHERE t.avaliacao_id = p_avaliacao_id AND t.matricula_id = v_matricula
     AND t.status = 'em_andamento'
   ORDER BY t.attempt_number DESC LIMIT 1;
  IF v_aberta IS NOT NULL THEN RETURN v_aberta; END IF;

  SELECT count(*) INTO v_usadas FROM academia.tentativas t
   WHERE t.avaliacao_id = p_avaliacao_id AND t.matricula_id = v_matricula
     AND t.status <> 'anulada';

  IF v_av.max_attempts IS NOT NULL AND v_usadas >= v_av.max_attempts THEN
    RAISE EXCEPTION 'Você já usou as % tentativa(s) desta avaliação', v_av.max_attempts;
  END IF;

  IF EXISTS (
    SELECT 1 FROM academia.tentativas t
     WHERE t.avaliacao_id = p_avaliacao_id AND t.matricula_id = v_matricula AND t.passed
  ) THEN
    RAISE EXCEPTION 'Você já foi aprovado nesta avaliação';
  END IF;

  v_numero := v_usadas + 1;

  -- Congela o enunciado: sem isso, o admin editar uma questão depois torna as
  -- tentativas antigas ininteligíveis na hora de auditar.
  SELECT jsonb_agg(jsonb_build_object(
           'id', q.id, 'text', q.text, 'description', q.description,
           'input_type', q.input_type, 'points', q.points,
           'order_index', q.order_index, 'is_required', q.is_required,
           'config', q.config - 'answer' - 'explanation' - 'rubric'
         ) ORDER BY q.order_index)
    INTO v_snapshot
    FROM academia.questoes q
   WHERE q.avaliacao_id = p_avaliacao_id AND q.is_active;

  IF v_snapshot IS NULL THEN
    RAISE EXCEPTION 'Esta avaliação ainda não tem questões';
  END IF;

  INSERT INTO academia.tentativas (avaliacao_id, matricula_id, attempt_number, snapshot)
  VALUES (p_avaliacao_id, v_matricula, v_numero, v_snapshot)
  RETURNING id INTO v_id;

  PERFORM academia.log_evento(v_matricula, 'tentativa_iniciada', 'tentativas', v_id,
                              jsonb_build_object('avaliacao_id', p_avaliacao_id,
                                                 'attempt_number', v_numero));
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION academia.save_resposta(
  p_tentativa_id uuid,
  p_questao_id   uuid,
  p_value        jsonb
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid; v_t record;
BEGIN
  v_matricula := academia.my_matricula_id();
  SELECT * INTO v_t FROM academia.tentativas t WHERE t.id = p_tentativa_id;

  IF v_t IS NULL OR v_t.matricula_id IS DISTINCT FROM v_matricula THEN
    RAISE EXCEPTION 'Tentativa não encontrada';
  END IF;
  IF v_t.status <> 'em_andamento' THEN
    RAISE EXCEPTION 'Esta tentativa já foi enviada';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM academia.questoes q
     WHERE q.id = p_questao_id AND q.avaliacao_id = v_t.avaliacao_id AND q.is_active
  ) THEN
    RAISE EXCEPTION 'Questão não pertence a esta avaliação';
  END IF;

  -- Rascunho: sobrescrever ANTES do envio é o comportamento esperado. O que o
  -- histórico preserva é a tentativa (attempt_number), não cada digitação.
  INSERT INTO academia.respostas (tentativa_id, questao_id, value)
  VALUES (p_tentativa_id, p_questao_id, p_value)
  ON CONFLICT (tentativa_id, questao_id)
  DO UPDATE SET value = EXCLUDED.value, answered_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION academia.submit_tentativa(p_tentativa_id uuid)
 RETURNS TABLE (status academia.tentativa_status, score numeric, max_score numeric, passed boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula   uuid;
  v_t           record;
  v_av          record;
  v_faltando    int;
  v_max         numeric;
  v_obtido      numeric;
  v_pendentes   int;
  v_status      academia.tentativa_status;
  v_passed      boolean;
  v_pct         numeric;
BEGIN
  v_matricula := academia.my_matricula_id();
  SELECT * INTO v_t FROM academia.tentativas t WHERE t.id = p_tentativa_id;
  IF v_t IS NULL OR v_t.matricula_id IS DISTINCT FROM v_matricula THEN
    RAISE EXCEPTION 'Tentativa não encontrada';
  END IF;
  IF v_t.status <> 'em_andamento' THEN
    RAISE EXCEPTION 'Esta tentativa já foi enviada';
  END IF;

  SELECT * INTO v_av FROM academia.avaliacoes a WHERE a.id = v_t.avaliacao_id;

  -- Tempo limite validado aqui também: o cronômetro do browser é enfeite.
  -- 60s de folga cobre latência e o clique no fim do tempo.
  IF v_av.time_limit_seconds IS NOT NULL
     AND now() > v_t.started_at + make_interval(secs => v_av.time_limit_seconds + 60) THEN
    UPDATE academia.tentativas
       SET status = 'anulada', submitted_at = now()
     WHERE id = p_tentativa_id;
    RAISE EXCEPTION 'Tempo esgotado: esta tentativa foi anulada';
  END IF;

  SELECT count(*) INTO v_faltando
    FROM academia.questoes q
   WHERE q.avaliacao_id = v_t.avaliacao_id AND q.is_active AND q.is_required
     AND NOT EXISTS (
       SELECT 1 FROM academia.respostas r
        WHERE r.tentativa_id = p_tentativa_id AND r.questao_id = q.id
          AND r.value IS NOT NULL AND jsonb_typeof(r.value) <> 'null'
     );
  IF v_faltando > 0 THEN
    RAISE EXCEPTION 'Ainda faltam % questão(ões) obrigatória(s)', v_faltando;
  END IF;

  -- Corrige tudo o que dá para corrigir sozinho.
  -- A correção vem de uma subquery, e não de um LATERAL direto no FROM: num
  -- UPDATE ... FROM o item lateral não enxerga a tabela alvo (`r`), e o
  -- Postgres recusa com "invalid reference to FROM-clause entry".
  UPDATE academia.respostas r
     SET is_correct = c.is_correct, points_awarded = c.points_awarded
    FROM (
      SELECT r2.id, x.is_correct, x.points_awarded
        FROM academia.respostas r2
        JOIN academia.questoes q ON q.id = r2.questao_id
        CROSS JOIN LATERAL academia._corrigir(q.input_type, q.config, q.points, r2.value) x
       WHERE r2.tentativa_id = p_tentativa_id
    ) c
   WHERE r.id = c.id;

  SELECT COALESCE(sum(q.points), 0) INTO v_max
    FROM academia.questoes q
   WHERE q.avaliacao_id = v_t.avaliacao_id AND q.is_active;

  SELECT COALESCE(sum(r.points_awarded), 0) INTO v_obtido
    FROM academia.respostas r WHERE r.tentativa_id = p_tentativa_id;

  SELECT count(*) INTO v_pendentes
    FROM academia.respostas r
   WHERE r.tentativa_id = p_tentativa_id AND r.is_correct IS NULL;

  v_pct := CASE WHEN v_max > 0 THEN round(v_obtido / v_max * 100, 2) ELSE NULL END;

  IF v_pendentes > 0 THEN
    -- Tem dissertativa: nota e aprovação só saem depois do humano.
    v_status := 'submetida';
    v_passed := NULL;
  ELSE
    v_status := 'corrigida';
    -- Sem nota de corte, a avaliação vale participação: enviar aprova.
    v_passed := CASE
                  WHEN v_av.passing_score IS NULL THEN true
                  ELSE COALESCE(v_pct, 0) >= v_av.passing_score
                END;
  END IF;

  UPDATE academia.tentativas t
     SET status = v_status, submitted_at = now(),
         graded_at = CASE WHEN v_status = 'corrigida' THEN now() ELSE NULL END,
         score = v_pct, max_score = v_max, passed = v_passed
   WHERE t.id = p_tentativa_id;

  PERFORM academia.log_evento(v_matricula, 'tentativa_submetida', 'tentativas', p_tentativa_id,
                              jsonb_build_object('avaliacao_id', v_t.avaliacao_id,
                                                 'score', v_pct, 'passed', v_passed,
                                                 'pendentes', v_pendentes));

  RETURN QUERY SELECT v_status, v_pct, v_max, v_passed;
END;
$$;

-- Correção humana de uma resposta dissertativa. Quando não sobra pendência,
-- promove a tentativa para 'corrigida' e recalcula nota e aprovação.
CREATE OR REPLACE FUNCTION academia.grade_resposta(
  p_resposta_id uuid,
  p_points      numeric,
  p_feedback    text DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_tentativa uuid; v_max numeric; v_obtido numeric; v_pendentes int;
  v_av record; v_pct numeric; v_matricula uuid; v_questao_points numeric;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode corrigir respostas';
  END IF;

  SELECT r.tentativa_id, q.points INTO v_tentativa, v_questao_points
    FROM academia.respostas r
    JOIN academia.questoes q ON q.id = r.questao_id
   WHERE r.id = p_resposta_id;
  IF v_tentativa IS NULL THEN RAISE EXCEPTION 'Resposta não encontrada'; END IF;

  IF p_points < 0 OR p_points > v_questao_points THEN
    RAISE EXCEPTION 'Nota fora do intervalo (0 a %)', v_questao_points;
  END IF;

  UPDATE academia.respostas
     SET points_awarded = p_points,
         is_correct = (p_points >= v_questao_points),
         feedback = COALESCE(p_feedback, feedback)
   WHERE id = p_resposta_id;

  SELECT count(*) INTO v_pendentes
    FROM academia.respostas r WHERE r.tentativa_id = v_tentativa AND r.is_correct IS NULL;
  IF v_pendentes > 0 THEN RETURN; END IF;

  SELECT t.matricula_id INTO v_matricula FROM academia.tentativas t WHERE t.id = v_tentativa;
  SELECT a.* INTO v_av FROM academia.avaliacoes a
    JOIN academia.tentativas t ON t.avaliacao_id = a.id WHERE t.id = v_tentativa;

  SELECT COALESCE(sum(q.points), 0) INTO v_max
    FROM academia.questoes q WHERE q.avaliacao_id = v_av.id AND q.is_active;
  SELECT COALESCE(sum(r.points_awarded), 0) INTO v_obtido
    FROM academia.respostas r WHERE r.tentativa_id = v_tentativa;

  v_pct := CASE WHEN v_max > 0 THEN round(v_obtido / v_max * 100, 2) ELSE NULL END;

  UPDATE academia.tentativas
     SET status = 'corrigida', graded_at = now(), graded_by = auth.uid(),
         score = v_pct, max_score = v_max,
         passed = CASE WHEN v_av.passing_score IS NULL THEN true
                       ELSE COALESCE(v_pct, 0) >= v_av.passing_score END
   WHERE id = v_tentativa;

  PERFORM academia.log_evento(v_matricula, 'tentativa_corrigida', 'tentativas', v_tentativa,
                              jsonb_build_object('score', v_pct));
END;
$$;

-- ===========================================================================
-- 3. Reordenação de questões (admin)
-- ===========================================================================

-- Mesma armadilha das aulas: a unique (avaliacao_id, order_index) é violada no
-- meio de um UPDATE que troca duas posições. Aqui a constraint É deferrable
-- (questões não têm soft delete), mas manter as duas fases custa nada e
-- protege caso a constraint vire índice parcial depois.
CREATE OR REPLACE FUNCTION academia.reorder_questoes(p_avaliacao_id uuid, p_ids uuid[])
 RETURNS TABLE (id uuid, order_index integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_total integer;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar questões';
  END IF;

  SELECT count(*) INTO v_total FROM academia.questoes q
   WHERE q.avaliacao_id = p_avaliacao_id AND q.is_active;
  IF v_total <> coalesce(array_length(p_ids, 1), 0) THEN
    RAISE EXCEPTION 'Reordenação parcial: recebi % ids para % questões. Recarregue a página.',
      coalesce(array_length(p_ids, 1), 0), v_total;
  END IF;

  UPDATE academia.questoes q SET order_index = (-t.ord)::integer
    FROM unnest(p_ids) WITH ORDINALITY AS t(qid, ord)
   WHERE q.id = t.qid AND q.avaliacao_id = p_avaliacao_id;

  UPDATE academia.questoes q SET order_index = (t.ord - 1)::integer, updated_at = now()
    FROM unnest(p_ids) WITH ORDINALITY AS t(qid, ord)
   WHERE q.id = t.qid AND q.avaliacao_id = p_avaliacao_id;

  RETURN QUERY
  SELECT q.id, q.order_index FROM academia.questoes q
   WHERE q.avaliacao_id = p_avaliacao_id ORDER BY q.order_index;
END;
$$;

-- ===========================================================================
-- 4. O gate: exercício da aula passa a ser obrigatório
-- ===========================================================================

-- Substitui a versão do Bloco 1, que só checava o vídeo. O `trigger_at_seconds`
-- que abre o modal no meio do vídeo é UX e é burlável pelo devtools; o gate de
-- verdade é este. Como a conclusão é a ÚNICA porta para a próxima aula, o
-- exercício fica obrigatório mesmo com o modal fechado na marra.
CREATE OR REPLACE FUNCTION academia.mark_aula_complete(p_aula_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid; v_percent integer; v_pendentes int;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sem matrícula ativa na Academia';
  END IF;

  IF NOT academia.is_aula_unlocked(p_aula_id, v_matricula) THEN
    RAISE EXCEPTION 'Aula bloqueada: conclua as anteriores primeiro';
  END IF;

  SELECT p.percent_watched INTO v_percent
    FROM academia.aula_video_progress p
   WHERE p.aula_id = p_aula_id AND p.matricula_id = v_matricula;

  IF COALESCE(v_percent, 0) < 95 THEN
    RAISE EXCEPTION 'Assista a aula até o fim para concluí-la (progresso atual: %/100)', COALESCE(v_percent, 0);
  END IF;

  SELECT count(*) INTO v_pendentes
    FROM academia.avaliacoes a
   WHERE a.aula_id = p_aula_id AND a.scope = 'aula' AND a.is_published
     AND NOT EXISTS (
       SELECT 1 FROM academia.tentativas t
        WHERE t.avaliacao_id = a.id AND t.matricula_id = v_matricula AND t.passed
     );
  IF v_pendentes > 0 THEN
    RAISE EXCEPTION 'Você ainda precisa ser aprovado em % exercício(s) desta aula', v_pendentes;
  END IF;

  INSERT INTO academia.aula_completions (aula_id, matricula_id)
  VALUES (p_aula_id, v_matricula)
  ON CONFLICT (aula_id, matricula_id) DO NOTHING;

  PERFORM academia.log_evento(v_matricula, 'aula_concluida', 'aulas', p_aula_id);
END;
$$;

-- ===========================================================================
-- 5. Grants
-- ===========================================================================

GRANT EXECUTE ON FUNCTION academia.start_tentativa(uuid),
                          academia.save_resposta(uuid, uuid, jsonb),
                          academia.submit_tentativa(uuid),
                          academia.grade_resposta(uuid, numeric, text),
                          academia.reorder_questoes(uuid, uuid[])
  TO authenticated, service_role;

-- _corrigir não tem gate próprio e enxerga o gabarito: só deve ser chamada de
-- dentro das RPCs acima. O ALTER DEFAULT PRIVILEGES do schema a concederia a
-- authenticated por padrão — revogamos explicitamente.
REVOKE ALL ON FUNCTION academia._corrigir(text, jsonb, numeric, jsonb) FROM anon, authenticated;
