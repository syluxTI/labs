-- ===========================================================================
-- Concluir aula deixa de exigir aprovação no exercício
-- ===========================================================================
--
-- O gate veio do Bloco 2 (20260812150000_academia_avaliacoes_rpcs.sql): quem
-- não tivesse tentativa `passed` em TODA avaliação de escopo 'aula' publicada
-- não conseguia concluir, e `mark_aula_complete` recusava com
--   'Você ainda precisa ser aprovado em % exercício(s) desta aula'.
--
-- O ponto é ONDE essa recusa aparecia: `AcademiaAulaPane` chama a RPC sozinho
-- assim que o vídeo bate 100% (`e.reached100`). Ou seja, a mensagem não era
-- resposta a um clique — ela pulava na tela no fim do vídeo, enquanto o aluno
-- assistia, sem que ele tivesse pedido nada. E voltava a cada reprodução.
--
-- Decisão do produto: as Perguntas do meio do vídeo continuam existindo e
-- continuam pausando a aula, mas não seguram mais a conclusão. As PROVAS
-- (scope 'modulo' / 'disciplina' / 'trilha') seguem intactas — são elas que
-- fecham módulo, disciplina e trilha, e nenhuma delas passa por aqui.
--
-- Resto da função idêntico à versão anterior: matrícula ativa, aula liberada e
-- 95% de vídeo continuam sendo pré-requisito.

CREATE OR REPLACE FUNCTION academia.mark_aula_complete(p_aula_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid; v_percent integer;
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

  INSERT INTO academia.aula_completions (aula_id, matricula_id)
  VALUES (p_aula_id, v_matricula)
  ON CONFLICT (aula_id, matricula_id) DO NOTHING;

  PERFORM academia.log_evento(v_matricula, 'aula_concluida', 'aulas', p_aula_id);
END;
$$;

COMMENT ON FUNCTION academia.mark_aula_complete(uuid) IS
  'Conclui a aula do aluno logado. Exige matrícula ativa, aula liberada e 95% de vídeo assistido. NÃO exige aprovação nos exercícios da aula (scope ''aula''): esse gate foi removido em 2026-09-23 porque a recusa aparecia sozinha no fim do vídeo, pela conclusão automática. As provas de módulo/disciplina/trilha seguem gateando o avanço.';
