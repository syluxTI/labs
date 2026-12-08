-- Admin passa a poder apagar Perguntas / avaliações / questões a QUALQUER
-- momento — mesmo já respondidas por aluno, mesmo com correção pendente.
--
-- ANTES: o painel do admin fazia `DELETE` direto na tabela e esbarrava no
-- `ON DELETE RESTRICT` de 20260812140002:
--
--   tentativas.avaliacao_id -> avaliacoes  RESTRICT
--   respostas.tentativa_id  -> tentativas  RESTRICT
--   respostas.questao_id    -> questoes    RESTRICT
--
-- e a tela respondia "já tem tentativas de alunos e não pode ser apagada.
-- Despublique-a." Decisão de produto: o admin apaga do mesmo jeito. As
-- tentativas e respostas dos alunos vão junto — é o preço aceito, e o diálogo
-- de confirmação diz isso com todas as letras.
--
-- POR QUE RPC E NÃO TROCAR O FK PARA CASCADE: o RESTRICT continua sendo a
-- rede para qualquer outro caminho (script, SQL solto, função futura) que
-- apague avaliação sem querer levar as respostas junto. Só estas duas
-- funções, com gate de admin, atravessam a rede — e atravessam de propósito.
--
-- TENTATIVA PRESA NA FILA: apagar UMA questão de upload/texto que era a única
-- ainda sem correção deixaria a tentativa em `submetida` para sempre — ninguém
-- mais teria o que corrigir e o aluno ficaria travado esperando o professor.
-- Por isso `admin_delete_questao` fecha essas tentativas com a mesma conta de
-- `grade_resposta` (20260814200000). Tentativas JÁ corrigidas não são
-- recalculadas: a nota delas foi dada e pode ter liberado a próxima etapa;
-- rebaixá-la em silêncio travaria aluno que já passou.
--
-- ARQUIVOS DE UPLOAD: `respostas.value` guarda o caminho no bucket das
-- comprovações. O Storage não aceita DELETE em `storage.objects` via SQL, então
-- o arquivo fica órfão no bucket. Aceito: não é visível a ninguém sem a
-- resposta que apontava para ele.

-- ============================================================================
-- 1) Apagar avaliação inteira (Perguntas da aula, Atividade, provas)
-- ============================================================================
CREATE OR REPLACE FUNCTION academia.admin_delete_avaliacao(p_avaliacao_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_respostas integer; v_tentativas integer;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode excluir avaliações';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM academia.avaliacoes WHERE id = p_avaliacao_id) THEN
    RAISE EXCEPTION 'Avaliação % não encontrada', p_avaliacao_id;
  END IF;

  -- Por tentativa E por questão: uma resposta pertence a uma tentativa desta
  -- avaliação, mas a questão também — cobrir os dois lados não custa nada e
  -- não deixa sobrar linha que estoure o RESTRICT de questoes.
  DELETE FROM academia.respostas r
   WHERE r.tentativa_id IN (SELECT t.id FROM academia.tentativas t WHERE t.avaliacao_id = p_avaliacao_id)
      OR r.questao_id  IN (SELECT q.id FROM academia.questoes q  WHERE q.avaliacao_id = p_avaliacao_id);
  GET DIAGNOSTICS v_respostas = ROW_COUNT;

  DELETE FROM academia.tentativas WHERE avaliacao_id = p_avaliacao_id;
  GET DIAGNOSTICS v_tentativas = ROW_COUNT;

  -- questoes vão por ON DELETE CASCADE.
  DELETE FROM academia.avaliacoes WHERE id = p_avaliacao_id;

  RETURN jsonb_build_object('tentativas', v_tentativas, 'respostas', v_respostas);
END;
$$;

REVOKE ALL ON FUNCTION academia.admin_delete_avaliacao(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION academia.admin_delete_avaliacao(uuid) TO authenticated;

-- ============================================================================
-- 2) Apagar uma questão
-- ============================================================================
CREATE OR REPLACE FUNCTION academia.admin_delete_questao(p_questao_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_avaliacao uuid; v_respostas integer; v_fechadas integer := 0;
  v_av record; v_max numeric; v_t record; v_obtido numeric; v_pct numeric;
  v_tentativas uuid[];
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode excluir questões';
  END IF;

  SELECT q.avaliacao_id INTO v_avaliacao FROM academia.questoes q WHERE q.id = p_questao_id;
  IF v_avaliacao IS NULL THEN
    RAISE EXCEPTION 'Questão % não encontrada', p_questao_id;
  END IF;

  -- Guarda quem tinha resposta nesta questão antes de apagar: são as únicas
  -- tentativas que podem ter ficado presas.
  SELECT array_agg(DISTINCT r.tentativa_id) INTO v_tentativas
    FROM academia.respostas r WHERE r.questao_id = p_questao_id;

  DELETE FROM academia.respostas WHERE questao_id = p_questao_id;
  GET DIAGNOSTICS v_respostas = ROW_COUNT;

  DELETE FROM academia.questoes WHERE id = p_questao_id;

  IF v_tentativas IS NOT NULL THEN
    SELECT a.* INTO v_av FROM academia.avaliacoes a WHERE a.id = v_avaliacao;
    SELECT COALESCE(sum(q.points), 0) INTO v_max
      FROM academia.questoes q WHERE q.avaliacao_id = v_avaliacao AND q.is_active;

    -- Mesma conta de grade_resposta, para tentativas submetidas que não têm
    -- mais nenhuma resposta esperando correção.
    FOR v_t IN
      SELECT t.id, t.matricula_id FROM academia.tentativas t
       WHERE t.id = ANY (v_tentativas)
         AND t.status = 'submetida'
         AND NOT EXISTS (SELECT 1 FROM academia.respostas r
                          WHERE r.tentativa_id = t.id AND r.is_correct IS NULL)
    LOOP
      SELECT COALESCE(sum(r.points_awarded), 0) INTO v_obtido
        FROM academia.respostas r WHERE r.tentativa_id = v_t.id;
      v_pct := CASE WHEN v_max > 0 THEN round(v_obtido / v_max * 100, 2) ELSE NULL END;

      UPDATE academia.tentativas
         SET status = 'corrigida', graded_at = now(), graded_by = auth.uid(),
             score = v_pct, max_score = v_max,
             passed = CASE WHEN v_av.passing_score IS NULL THEN true
                           ELSE COALESCE(v_pct, 0) >= v_av.passing_score END
       WHERE id = v_t.id;

      PERFORM academia.log_evento(v_t.matricula_id, 'tentativa_corrigida', 'tentativas', v_t.id,
                                  jsonb_build_object('score', v_pct, 'motivo', 'questao_excluida'));
      v_fechadas := v_fechadas + 1;
    END LOOP;
  END IF;

  RETURN jsonb_build_object('respostas', v_respostas, 'tentativas_fechadas', v_fechadas);
END;
$$;

REVOKE ALL ON FUNCTION academia.admin_delete_questao(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION academia.admin_delete_questao(uuid) TO authenticated;
