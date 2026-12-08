-- Academia — Atividades, parte 2 de 2: coerência das linhas e as duas RPCs.
-- (a parte 1, 20260820170000, cria o valor 'atividade' no enum — ver o porquê
--  da separação lá.)

-- ---------------------------------------------------------------------------
-- 1. As travas de coerência abrem espaço para o tipo novo
-- ---------------------------------------------------------------------------
-- `ck_academia_avaliacao_escopo` prendia scope='aula' a kind='exercicio'. Uma
-- aula passa a poder ter os dois: as Perguntas (que disparam no meio do vídeo)
-- e a Atividade (que o aluno abre pelo botão).
ALTER TABLE academia.avaliacoes DROP CONSTRAINT IF EXISTS ck_academia_avaliacao_escopo;
ALTER TABLE academia.avaliacoes ADD CONSTRAINT ck_academia_avaliacao_escopo CHECK (
     (scope = 'aula'   AND aula_id IS NOT NULL AND kind IN ('exercicio', 'atividade'))
  OR (scope = 'modulo' AND modulo_id IS NOT NULL AND aula_id IS NULL)
  OR (scope = 'trilha' AND modulo_id IS NULL AND aula_id IS NULL)
);

-- O gatilho no meio do vídeo é exigência das Perguntas, não da Atividade: ela
-- não se abre sozinha, é o aluno que clica. Sem esta mudança, toda atividade de
-- aula teria de inventar um `trigger_at_percent` que ninguém lê.
ALTER TABLE academia.avaliacoes DROP CONSTRAINT IF EXISTS ck_academia_avaliacao_trigger;
ALTER TABLE academia.avaliacoes ADD CONSTRAINT ck_academia_avaliacao_trigger CHECK (
  kind <> 'exercicio' OR scope <> 'aula'
  OR num_nonnulls(trigger_at_seconds, trigger_at_percent) = 1
);

COMMENT ON COLUMN academia.avaliacoes.kind IS
  'exercicio = as "Perguntas" que abrem no meio do vídeo (exigem trigger). '
  'atividade = a avaliação do professor, aberta pelo aluno, com o vídeo reduzido. '
  'prova = fechamento de módulo ou da trilha, corrigida só no envio.';

-- ---------------------------------------------------------------------------
-- 2. Correção de UMA resposta, na hora
-- ---------------------------------------------------------------------------
-- É o que sustenta o botão "Verificar" da atividade: o aluno responde, confere
-- na hora e vê o passo a passo do cálculo — em vez de descobrir dez questões
-- depois que errou a primeira.
--
-- Por que uma RPC, e não corrigir no navegador: o gabarito NÃO PODE descer. A
-- view `questoes_publicas` existe justamente para servir a questão sem o campo
-- `answer`; se o front comparasse a resposta, o gabarito viajaria junto e a
-- atividade viraria enfeite (basta abrir o DevTools). A correção continua
-- inteira dentro de `academia._corrigir`, no servidor — esta função só decide
-- QUANDO corrigir, nunca COMO.
--
-- `explanation` e `calc_steps` saem de `questoes.config` e são devolvidos aqui
-- porque são a razão de ser da verificação imediata. Eles não revelam o
-- gabarito de outras questões: cada chamada devolve o de uma questão que o
-- aluno acabou de responder.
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

  RETURN QUERY
    SELECT v_c.is_correct,
           v_c.points_awarded,
           NULLIF(v_q.config ->> 'explanation', ''),
           COALESCE(v_q.config -> 'calcSteps', '[]'::jsonb);
END;
$$;

COMMENT ON FUNCTION academia.verificar_resposta IS
  'Corrige UMA resposta na hora e devolve o retorno didático (explicação e passo a passo). '
  'O gabarito não sai daqui: a comparação acontece em academia._corrigir, no servidor.';

REVOKE ALL ON FUNCTION academia.verificar_resposta(uuid, uuid, jsonb) FROM public;
GRANT EXECUTE ON FUNCTION academia.verificar_resposta(uuid, uuid, jsonb) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Amarrar uma atividade a uma aula
-- ---------------------------------------------------------------------------
-- Atividade importada nasce no MÓDULO, sem aula: quem sabe qual vídeo casa com
-- qual avaliação é o time de conteúdo, não o importador. Escolher a aula muda
-- `scope`, `aula_id` e `modulo_id` de uma vez — se isso fosse um UPDATE do
-- front em três colunas, qualquer ordem intermediária violaria o CHECK de
-- escopo e o admin veria um erro de constraint sem sentido.
--
-- Passar p_aula_id = NULL devolve a atividade para o módulo daquela aula.
CREATE OR REPLACE FUNCTION academia.admin_atribuir_atividade(
  p_avaliacao_id uuid,
  p_aula_id      uuid
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_av        record;
  v_modulo_id uuid;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode mover atividades';
  END IF;

  SELECT * INTO v_av FROM academia.avaliacoes a WHERE a.id = p_avaliacao_id;
  IF v_av IS NULL THEN
    RAISE EXCEPTION 'Atividade não encontrada';
  END IF;
  IF v_av.kind <> 'atividade' THEN
    RAISE EXCEPTION 'Só atividades são movidas por aqui';
  END IF;

  IF p_aula_id IS NULL THEN
    -- Volta para o módulo. Sem módulo conhecido não há para onde voltar.
    v_modulo_id := COALESCE(
      v_av.modulo_id,
      (SELECT a.modulo_id FROM academia.aulas a WHERE a.id = v_av.aula_id)
    );
    IF v_modulo_id IS NULL THEN
      RAISE EXCEPTION 'Atividade sem módulo de origem';
    END IF;
    UPDATE academia.avaliacoes
       SET scope = 'modulo', modulo_id = v_modulo_id, aula_id = NULL, updated_at = now()
     WHERE id = p_avaliacao_id;
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM academia.aulas a WHERE a.id = p_aula_id) THEN
    RAISE EXCEPTION 'Aula não encontrada';
  END IF;

  UPDATE academia.avaliacoes
     SET scope = 'aula', aula_id = p_aula_id, modulo_id = NULL, updated_at = now()
   WHERE id = p_avaliacao_id;
END;
$$;

COMMENT ON FUNCTION academia.admin_atribuir_atividade IS
  'Move uma atividade entre o módulo e uma aula, trocando scope/aula_id/modulo_id numa tacada — '
  'o CHECK de escopo não admite estado intermediário.';

REVOKE ALL ON FUNCTION academia.admin_atribuir_atividade(uuid, uuid) FROM public;
GRANT EXECUTE ON FUNCTION academia.admin_atribuir_atividade(uuid, uuid) TO authenticated;
