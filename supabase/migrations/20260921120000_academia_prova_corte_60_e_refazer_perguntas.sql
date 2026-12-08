-- Academia — duas regras de produto que faltavam no servidor:
--
-- 1. PROVA SEM NOTA DE CORTE APROVAVA TODO MUNDO. `submit_tentativa` trata
--    `passing_score IS NULL` como "vale participação: enviar aprova" — regra
--    certa para atividade e Perguntas, desastrosa para prova. E é a aprovação
--    na prova que `modulo_vencido` / `disciplina_vencida` exigem para abrir o
--    módulo e a disciplina seguintes: uma prova cadastrada sem corte (o
--    formulário admite o campo em branco) liberava a disciplina inteira para
--    quem entregasse a folha em branco.
--
--    A partir daqui, PROVA TEM PISO DE 60%. Não é default de formulário, que o
--    admin apaga sem perceber: é CHECK na tabela, e o backfill sobe para 60 o
--    que estava em branco ou abaixo disso. Acima de 60 continua decisão do
--    admin — o piso não é teto.
--
-- 2. REFAZER AS PERGUNTAS DO VÍDEO. `start_tentativa` recusa quem já passou
--    ("Você já foi aprovado nesta avaliação"), e é assim que tem de ser: a
--    aprovação é o que libera concluir a aula, e refazer não pode colocá-la em
--    risco. Mas o aluno que quer treinar de novo a questão dos 5:12 ficava sem
--    caminho nenhum.
--
--    `treinar_resposta` resolve por fora do ciclo da tentativa: confere UMA
--    resposta e devolve a mesma explicação de `verificar_resposta`, sem gravar
--    em `respostas`, sem abrir tentativa e sem tocar em `passed`. Quantas vezes
--    o aluno quiser, antes ou depois de ter acertado.
SET check_function_bodies = false;

-- ===========================================================================
-- 1. Piso de 60% na prova
-- ===========================================================================

-- Backfill ANTES do CHECK: com prova em branco na tabela, a constraint nasceria
-- inválida e o ALTER falharia.
UPDATE academia.avaliacoes
   SET passing_score = 60
 WHERE kind = 'prova'
   AND (passing_score IS NULL OR passing_score < 60);

ALTER TABLE academia.avaliacoes DROP CONSTRAINT IF EXISTS ck_academia_prova_corte_minimo;
ALTER TABLE academia.avaliacoes ADD CONSTRAINT ck_academia_prova_corte_minimo CHECK (
  kind <> 'prova' OR (passing_score IS NOT NULL AND passing_score >= 60)
);

COMMENT ON COLUMN academia.avaliacoes.passing_score IS
  'Nota de corte em %, comparada com >=. NULL vale "sem corte: enviar aprova" e só é '
  'admitido em atividade e Perguntas. Prova exige 60 ou mais — ck_academia_prova_corte_minimo —, '
  'porque é a aprovação na prova que abre o módulo e a disciplina seguintes.';

-- ===========================================================================
-- 2. Treinar uma pergunta do vídeo, fora do ciclo da tentativa
-- ===========================================================================

-- Mesmo retorno de `verificar_resposta` (os dois alimentam o mesmo popup), com
-- duas diferenças que são o ponto da função:
--
--   - não recebe tentativa e não escreve NADA. Nenhuma linha de `respostas`
--     muda, nenhuma tentativa é aberta ou fechada, `passed` fica onde estava.
--     Refazer é treino; a nota que vale já foi registrada.
--   - não tem limite. Não consulta `max_attempts` porque não gasta tentativa.
--
-- O gabarito continua sem descer: a comparação é `academia._corrigir`, aqui
-- dentro, e o mapa de explicações só é resolvido pela chave que o aluno marcou.
CREATE OR REPLACE FUNCTION academia.treinar_resposta(
  p_questao_id uuid,
  p_value      jsonb
) RETURNS TABLE (
  is_correct     boolean,
  points_awarded numeric,
  explanation    text,
  calc_steps     jsonb
)
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_q         record;
  v_av        record;
  v_c         record;
  v_mapa      jsonb;
  v_expl      text;
BEGIN
  IF NOT academia.has_access() THEN
    RAISE EXCEPTION 'Sem acesso à Academia';
  END IF;

  SELECT * INTO v_q FROM academia.questoes q WHERE q.id = p_questao_id AND q.is_active;
  IF v_q IS NULL THEN
    RAISE EXCEPTION 'Questão não encontrada';
  END IF;

  SELECT * INTO v_av FROM academia.avaliacoes a WHERE a.id = v_q.avaliacao_id;
  IF v_av IS NULL OR NOT v_av.is_published THEN
    RAISE EXCEPTION 'Avaliação não encontrada ou não publicada';
  END IF;

  -- Só as Perguntas do vídeo. Prova e atividade têm o seu próprio ciclo, com
  -- nota e tentativa; um "treinar" ali seria um jeito de conferir o gabarito
  -- questão a questão antes de enviar.
  IF v_av.scope <> 'aula' OR v_av.kind <> 'exercicio' THEN
    RAISE EXCEPTION 'Só as Perguntas da aula podem ser refeitas em treino';
  END IF;

  -- Aluno treina o que já pode assistir. Quem é da equipe não tem matrícula e
  -- passa direto — é assim que a tela do aluno é revisada por dentro.
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NOT NULL
     AND NOT academia.is_aula_unlocked(v_av.aula_id, v_matricula) THEN
    RAISE EXCEPTION 'Aula bloqueada: conclua as anteriores primeiro';
  END IF;

  SELECT c.is_correct, c.points_awarded INTO v_c
    FROM academia._corrigir(v_q.input_type, v_q.config, v_q.points, p_value) c;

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

COMMENT ON FUNCTION academia.treinar_resposta IS
  'Confere uma Pergunta do vídeo em modo TREINO: mesma explicação de verificar_resposta, '
  'sem gravar resposta, sem abrir tentativa e sem limite de vezes. Existe porque '
  'start_tentativa recusa quem já foi aprovado — e refazer não pode pôr a aprovação em risco.';

GRANT EXECUTE ON FUNCTION academia.treinar_resposta(uuid, jsonb) TO authenticated, service_role;
