-- Academia — Perguntas no vídeo: minutagem exata e explicação POR OPÇÃO.
--
-- Duas mudanças de produto chegam juntas porque dependem da mesma peça:
--
-- 1. O admin marca o ponto do vídeo em MINUTAGEM (mm:ss), não em porcentagem.
--    Isto não precisa de DDL: a coluna `trigger_at_seconds` já existe desde
--    20260812140002 e o CHECK `ck_academia_avaliacao_trigger` já aceita
--    qualquer um dos dois. O front passa a gravar segundos e a deixar
--    `trigger_at_percent` nulo; as Perguntas antigas continuam valendo pelo
--    percentual (o player cai nele quando não há segundos).
--
-- 2. Cada OPÇÃO da questão ganha a sua explicação — por que aquela alternativa
--    está certa ou errada. Guardadas em `questoes.config.option_explanations`,
--    um mapa {id_da_opcao: texto}.
--
-- E é o (2) que exige SQL. A explicação por opção é gabarito disfarçado: um
-- "esta está errada porque o CAC não entra aqui" ao lado da letra B entrega a
-- resposta a quem abrir o DevTools. Então ela segue a mesma regra de `answer`:
--
--   - sai de `questoes_publicas` e do snapshot da tentativa;
--   - volta ao aluno SÓ por `verificar_resposta`, e só a da opção que ELE
--     acabou de escolher.
SET check_function_bodies = false;

-- ---------------------------------------------------------------------------
-- 1. O contrato do config
-- ---------------------------------------------------------------------------
COMMENT ON COLUMN academia.questoes.config IS
  'Contrato por input_type. radio: {options:[{id,label}],answer,explanation,option_explanations}; checkbox: {options,answer:[],partial_credit,option_explanations}; textarea: {min_chars,max_chars,placeholder,rubric}; textarea_multi: {parts:[{key,label,min_chars}]}; rating|escala: {min,max,labels}; numero: {answer,tolerance,unit}; ordenar: {options,answer:[]}; upload: {bucket,accept,max_files}. Regra única: config.answer presente => auto-corrigível; ausente => correção manual. answer, explanation, option_explanations e rubric NUNCA são expostos ao aluno — ver academia.questoes_publicas.';

-- ---------------------------------------------------------------------------
-- 2. A view do aluno também tira `option_explanations`
-- ---------------------------------------------------------------------------
-- security_invoker = false continua INTENCIONAL — ver o COMMENT abaixo.
CREATE OR REPLACE VIEW academia.questoes_publicas
WITH (security_invoker = false) AS
SELECT q.id,
       q.avaliacao_id,
       q.text,
       q.description,
       q.input_type,
       q.points,
       q.order_index,
       q.is_required,
       (q.config - 'answer' - 'explanation' - 'option_explanations' - 'rubric') AS config
  FROM academia.questoes q
  JOIN academia.avaliacoes a ON a.id = q.avaliacao_id
 WHERE q.is_active AND a.is_published AND academia.has_access();

COMMENT ON VIEW academia.questoes_publicas IS
  'ATENÇÃO: security_invoker = false é INTENCIONAL e necessário. A view roda como owner justamente para contornar a policy só-admin de academia.questoes e devolver ao aluno a questão SEM o gabarito (config - answer - explanation - option_explanations - rubric). Trocar para security_invoker = true faz a view voltar vazia para alunos. Não "consertar".';

-- ---------------------------------------------------------------------------
-- 3. O snapshot da tentativa também
-- ---------------------------------------------------------------------------
-- `tentativas.snapshot` é lido pelo próprio aluno (RLS por matrícula). Deixar
-- a explicação por opção ali dentro anularia o item 2: bastaria consultar a
-- tentativa em vez da view.
--
-- Cópia de 20260812150000 com UMA mudança — o `- 'option_explanations'` no
-- jsonb do snapshot.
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
           'config', q.config - 'answer' - 'explanation' - 'option_explanations' - 'rubric'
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

-- ---------------------------------------------------------------------------
-- 4. A verificação devolve a explicação DA OPÇÃO ESCOLHIDA
-- ---------------------------------------------------------------------------
-- Mesma assinatura de 20260820170001 (o `explanation` de retorno serve aos dois
-- players), com a escolha do texto mudada:
--
--   1º  config.option_explanations -> opção que o aluno marcou;
--   2º  config.explanation (a explicação geral da questão), como antes.
--
-- Não vaza as outras opções: cada chamada resolve o mapa pela chave que veio em
-- p_value, e o mapa inteiro nunca é devolvido. Em checkbox o aluno marca várias
-- e recebe a explicação de cada uma que marcou — nada sobre as que deixou em
-- branco.
CREATE OR REPLACE FUNCTION academia.verificar_resposta(
  p_tentativa_id uuid,
  p_questao_id   uuid,
  p_value        jsonb
) RETURNS TABLE (
  is_correct     boolean,
  points_awarded numeric,
  explanation    text,
  calc_steps     jsonb
)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_t         record;
  v_q         record;
  v_c         record;
  v_mapa      jsonb;
  v_expl      text;
BEGIN
  v_matricula := academia.my_matricula_id();

  SELECT * INTO v_t FROM academia.tentativas t WHERE t.id = p_tentativa_id;
  IF v_t IS NULL OR v_t.matricula_id IS DISTINCT FROM v_matricula THEN
    RAISE EXCEPTION 'Tentativa não encontrada';
  END IF;
  IF v_t.status <> 'em_andamento' THEN
    RAISE EXCEPTION 'Esta tentativa já foi enviada';
  END IF;

  SELECT * INTO v_q
    FROM academia.questoes q
   WHERE q.id = p_questao_id AND q.avaliacao_id = v_t.avaliacao_id AND q.is_active;
  IF v_q IS NULL THEN
    RAISE EXCEPTION 'Questão não pertence a esta avaliação';
  END IF;

  SELECT c.is_correct, c.points_awarded INTO v_c
    FROM academia._corrigir(v_q.input_type, v_q.config, v_q.points, p_value) c;

  -- Grava já corrigida. O `submit_tentativa` no fim recorrige tudo, e chega ao
  -- mesmo resultado: `_corrigir` é IMMUTABLE e o valor gravado é o mesmo.
  INSERT INTO academia.respostas (tentativa_id, questao_id, value, is_correct, points_awarded)
  VALUES (p_tentativa_id, p_questao_id, p_value, v_c.is_correct, v_c.points_awarded)
  ON CONFLICT (tentativa_id, questao_id)
  DO UPDATE SET value          = EXCLUDED.value,
                is_correct     = EXCLUDED.is_correct,
                points_awarded = EXCLUDED.points_awarded,
                answered_at    = now();

  v_mapa := v_q.config -> 'option_explanations';
  IF jsonb_typeof(v_mapa) = 'object'
     AND p_value IS NOT NULL AND jsonb_typeof(p_value) <> 'null' THEN
    IF jsonb_typeof(p_value) = 'array' THEN
      SELECT string_agg(NULLIF(v_mapa ->> esc.valor, ''), E'\n\n' ORDER BY esc.ord)
        INTO v_expl
        FROM jsonb_array_elements_text(p_value) WITH ORDINALITY AS esc(valor, ord);
    ELSE
      v_expl := NULLIF(v_mapa ->> (p_value #>> '{}'), '');
    END IF;
  END IF;

  RETURN QUERY
    SELECT v_c.is_correct,
           v_c.points_awarded,
           COALESCE(NULLIF(v_expl, ''), NULLIF(v_q.config ->> 'explanation', '')),
           COALESCE(v_q.config -> 'calcSteps', '[]'::jsonb);
END;
$$;

COMMENT ON FUNCTION academia.verificar_resposta IS
  'Corrige UMA resposta na hora e devolve o retorno didático: a explicação da OPÇÃO que o aluno escolheu (config.option_explanations), com fallback na explicação geral da questão, mais o passo a passo do cálculo. O gabarito não sai daqui: a comparação acontece em academia._corrigir, no servidor, e o mapa de explicações nunca é devolvido inteiro.';
