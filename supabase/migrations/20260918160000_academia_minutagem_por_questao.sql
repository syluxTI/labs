-- Academia — a minutagem desce da "Perguntas" para CADA QUESTÃO.
--
-- O gatilho nasceu no escopo errado. Uma "Perguntas da aula" com três questões
-- tinha UM `trigger_at_seconds`, e as três abriam juntas naquele segundo — o
-- que obrigava o admin a criar uma avaliação separada por momento do vídeo só
-- para perguntar coisas diferentes em minutos diferentes. Agora é o contrário
-- do que era: a avaliação é o CONJUNTO das perguntas da aula, e cada questão
-- diz em que segundo ela entra.
--
-- Assim o admin escreve "Perguntas da aula 3" com duas questões: a primeira
-- aos 2:00, a segunda aos 5:00. O vídeo para duas vezes, cada uma com a sua
-- pergunta.
--
-- Nada disto é o gate de avanço — quem impede de concluir a aula continua
-- sendo `academia.mark_aula_complete`, que exige tentativa aprovada.

-- ---------------------------------------------------------------------------
-- 1. A coluna nova
-- ---------------------------------------------------------------------------
ALTER TABLE academia.questoes
  ADD COLUMN IF NOT EXISTS trigger_at_seconds integer;

ALTER TABLE academia.questoes DROP CONSTRAINT IF EXISTS ck_academia_questao_trigger;
ALTER TABLE academia.questoes ADD CONSTRAINT ck_academia_questao_trigger CHECK (
  trigger_at_seconds IS NULL OR trigger_at_seconds >= 0
);

COMMENT ON COLUMN academia.questoes.trigger_at_seconds IS
  'Minutagem exata em que ESTA questão abre, em segundos desde o início do vídeo. '
  'Só tem efeito em questão de avaliação com scope=aula e kind=exercicio (as Perguntas). '
  'NULL = sem gatilho próprio; o front cai no gatilho da avaliação (legado) e, na falta dele, no fim do vídeo.';

-- ---------------------------------------------------------------------------
-- 2. As Perguntas que já existem não podem mudar de comportamento
-- ---------------------------------------------------------------------------
-- Cada questão herda o gatilho que era da avaliação. Sem isto, toda pergunta
-- já cadastrada ficaria sem minutagem e cairia no fim do vídeo — as aulas em
-- produção mudariam de comportamento sozinhas.
UPDATE academia.questoes q
   SET trigger_at_seconds = a.trigger_at_seconds
  FROM academia.avaliacoes a
 WHERE a.id = q.avaliacao_id
   AND a.scope = 'aula'
   AND a.kind = 'exercicio'
   AND a.trigger_at_seconds IS NOT NULL
   AND q.trigger_at_seconds IS NULL;

-- ---------------------------------------------------------------------------
-- 3. A avaliação deixa de ser obrigada a ter gatilho
-- ---------------------------------------------------------------------------
-- O CHECK exigia exatamente UM de (trigger_at_seconds, trigger_at_percent) em
-- toda Pergunta. Com o gatilho na questão, a avaliação não precisa de nenhum —
-- mas continua não podendo ter os dois, senão não se sabe qual vale para as
-- questões sem minutagem própria.
ALTER TABLE academia.avaliacoes DROP CONSTRAINT IF EXISTS ck_academia_avaliacao_trigger;
ALTER TABLE academia.avaliacoes ADD CONSTRAINT ck_academia_avaliacao_trigger CHECK (
  num_nonnulls(trigger_at_seconds, trigger_at_percent) <= 1
);

COMMENT ON COLUMN academia.avaliacoes.trigger_at_seconds IS
  'LEGADO. O gatilho agora é por questão (academia.questoes.trigger_at_seconds). '
  'Aqui só sobrevive como fallback das questões cadastradas antes da mudança — '
  'o formulário do admin não grava mais este campo.';

COMMENT ON COLUMN academia.avaliacoes.trigger_at_percent IS
  'LEGADO. Mesmo papel de avaliacoes.trigger_at_seconds, em % da duração: fallback '
  'das Perguntas antigas, para as quais nunca existiu minutagem em segundos.';

-- ---------------------------------------------------------------------------
-- 4. A minutagem precisa chegar ao aluno
-- ---------------------------------------------------------------------------
-- Diferente de `answer` e `option_explanations`, esta coluna NÃO é gabarito:
-- é quando a pergunta aparece, e é o navegador que abre o diálogo no segundo
-- certo. Sem ela na view, o aluno não teria como saber a hora.
--
-- A coluna entra no FIM do SELECT de propósito: `CREATE OR REPLACE VIEW` só
-- aceita acrescentar colunas ao final, mantendo nome, tipo e ordem das que já
-- existem.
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
       (q.config - 'answer' - 'explanation' - 'option_explanations' - 'rubric') AS config,
       q.trigger_at_seconds
  FROM academia.questoes q
  JOIN academia.avaliacoes a ON a.id = q.avaliacao_id
 WHERE q.is_active AND a.is_published AND academia.has_access();

COMMENT ON VIEW academia.questoes_publicas IS
  'ATENÇÃO: security_invoker = false é INTENCIONAL e necessário. A view roda como owner justamente para contornar a policy só-admin de academia.questoes e devolver ao aluno a questão SEM o gabarito (config - answer - explanation - option_explanations - rubric). Trocar para security_invoker = true faz a view voltar vazia para alunos. Não "consertar". trigger_at_seconds vai junto de propósito: não é gabarito, é quando a pergunta abre, e quem abre é o navegador.';

-- ---------------------------------------------------------------------------
-- 5. O snapshot da tentativa registra a minutagem
-- ---------------------------------------------------------------------------
-- Cópia de 20260918120000 com UMA mudança: `trigger_at_seconds` no objeto
-- congelado. Auditar uma tentativa antiga sem saber em que ponto do vídeo a
-- pergunta tinha aparecido deixaria metade da história de fora.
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
           'trigger_at_seconds', q.trigger_at_seconds,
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
