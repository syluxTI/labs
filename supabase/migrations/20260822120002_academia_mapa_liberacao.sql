-- Academia — o mapa de liberação do aluno, numa consulta só.
--
-- POR QUE ISTO EXISTE: até aqui o front reimplementava o bloqueio numa linha
-- (`completed.has(id) || proximaAula?.id === id`, useAcademiaTrilha.ts). Isso
-- funcionava enquanto a regra era "aula anterior concluída". Com provas
-- travando módulo e disciplina, manter dois cérebros — um em SQL, outro em
-- TypeScript — significa que eles vão divergir; e a divergência aparece do pior
-- jeito possível: o cadeado abre na tela, o aluno clica, e o servidor recusa.
--
-- Então o servidor passa a dizer o que está liberado, e o front só desenha.
--
-- O `motivo` não é enfeite: um cadeado que não explica o que fazer transforma
-- "faça a prova do módulo 1" em suporte. Ele vem daqui porque só aqui se sabe
-- QUAL regra barrou.
CREATE OR REPLACE FUNCTION academia.meu_mapa_liberacao()
 RETURNS TABLE(
   tipo     text,   -- 'disciplina' | 'modulo' | 'aula'
   id       uuid,
   liberado boolean,
   vencido  boolean,
   motivo   text
 )
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid;
BEGIN
  v_matricula := academia.my_matricula_id();

  -- QUEM É DA EQUIPE NÃO TEM MATRÍCULA, e precisa conseguir olhar o curso.
  --
  -- Sem este caso, a tela do aluno aparecia com TUDO trancado para quem monta
  -- o conteúdo — inclusive a primeira disciplina, que nunca deveria estar
  -- fechada. Não é bug de regra: é ausência de aluno. O `motivo` diz isso em
  -- voz alta, para a tela poder avisar que aquilo não é o que o aluno vê.
  IF v_matricula IS NULL THEN
    IF academia.is_staff() THEN
      RETURN QUERY
        SELECT 'disciplina'::text, d.id, true, false, 'Visualização da equipe'::text
          FROM academia.disciplinas d
         WHERE d.is_published AND d.deleted_at IS NULL
        UNION ALL
        SELECT 'modulo'::text, m.id, true, false, 'Visualização da equipe'::text
          FROM academia.modulos m
         WHERE m.is_published AND m.deleted_at IS NULL
        UNION ALL
        SELECT 'aula'::text, a.id, true, false, 'Visualização da equipe'::text
          FROM academia.aulas a
         WHERE a.is_published AND a.deleted_at IS NULL;
    END IF;
    RETURN;
  END IF;

  RETURN QUERY
  WITH disc AS (
    SELECT d.id, d.title, d.sort_order,
           academia.disciplina_liberada(d.id, v_matricula) AS liberada,
           academia.disciplina_vencida(d.id, v_matricula)  AS vencida
      FROM academia.disciplinas d
     WHERE d.is_published AND d.deleted_at IS NULL
  ),
  mod AS (
    SELECT m.id, m.title, m.sort_order, m.disciplina_id,
           academia.modulo_liberado(m.id, v_matricula) AS liberado,
           academia.modulo_vencido(m.id, v_matricula)  AS vencido
      FROM academia.modulos m
      JOIN disc ON disc.id = m.disciplina_id
     WHERE m.is_published AND m.deleted_at IS NULL
  )
  -- Disciplinas
  SELECT 'disciplina'::text, disc.id, disc.liberada, disc.vencida,
         CASE WHEN disc.liberada THEN NULL
              ELSE 'Conclua a disciplina anterior — inclusive a prova dela.'
         END
    FROM disc

  UNION ALL

  -- Módulos. O motivo distingue os dois jeitos de estar trancado, porque a
  -- ação que destrava é diferente em cada um.
  SELECT 'modulo'::text, mod.id, mod.liberado, mod.vencido,
         CASE
           WHEN mod.liberado THEN NULL
           WHEN NOT (SELECT disc.liberada FROM disc WHERE disc.id = mod.disciplina_id)
             THEN 'Esta disciplina ainda não abriu.'
           ELSE 'Termine o módulo anterior e seja aprovado na prova dele.'
         END
    FROM mod

  UNION ALL

  -- Aulas
  SELECT 'aula'::text, a.id,
         academia.is_aula_unlocked(a.id, v_matricula),
         EXISTS (
           SELECT 1 FROM academia.aula_completions c
            WHERE c.aula_id = a.id AND c.matricula_id = v_matricula
         ),
         CASE
           WHEN academia.is_aula_unlocked(a.id, v_matricula) THEN NULL
           WHEN NOT mod.liberado THEN 'Este módulo ainda não abriu.'
           ELSE 'Conclua a aula anterior.'
         END
    FROM academia.aulas a
    JOIN mod ON mod.id = a.modulo_id
   WHERE a.is_published AND a.deleted_at IS NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.meu_mapa_liberacao() TO authenticated;

COMMENT ON FUNCTION academia.meu_mapa_liberacao IS
  'O que o aluno logado pode abrir, e por que não pode o resto. Fonte única do '
  'cadeado: o front desenha, não decide.';

-- ===========================================================================
-- Conclusão do programa
-- ===========================================================================
-- Passa a exigir a prova final do curso, além das disciplinas. Antes contava
-- provas de módulo, que agora são portões intermediários — o fecho do programa
-- é a prova da trilha.
CREATE OR REPLACE FUNCTION academia.pode_agendar_conclusao()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_disciplinas int;
  v_pendentes int;
  v_prova_final uuid;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN RETURN false; END IF;

  SELECT count(*) INTO v_disciplinas
    FROM academia.disciplinas d
   WHERE d.is_published AND d.deleted_at IS NULL;
  IF v_disciplinas = 0 THEN RETURN false; END IF;

  SELECT count(*) INTO v_pendentes
    FROM academia.disciplinas d
   WHERE d.is_published AND d.deleted_at IS NULL
     AND NOT academia.disciplina_vencida(d.id, v_matricula);
  IF v_pendentes > 0 THEN RETURN false; END IF;

  -- A prova final do curso, quando existe, é o último portão. Quando não
  -- existe, terminar todas as disciplinas já conclui — mesma regra de "prova
  -- que não existe não tranca" que vale nos outros níveis.
  SELECT av.id INTO v_prova_final
    FROM academia.avaliacoes av
   WHERE av.scope = 'trilha' AND av.kind = 'prova' AND av.is_published
   ORDER BY av.sort_order LIMIT 1;

  IF v_prova_final IS NULL THEN RETURN true; END IF;
  RETURN academia.aprovado_em(v_prova_final, v_matricula);
END;
$$;

GRANT EXECUTE ON FUNCTION academia.pode_agendar_conclusao() TO authenticated;

-- ===========================================================================
-- Admin
-- ===========================================================================
CREATE OR REPLACE FUNCTION academia.admin_reorder_disciplinas(p_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar disciplinas';
  END IF;

  UPDATE academia.disciplinas d
     SET sort_order = x.ordem, updated_at = now()
    FROM (SELECT unnest(p_ids) AS id, generate_subscripts(p_ids, 1) - 1 AS ordem) x
   WHERE d.id = x.id;
END;
$$;

-- Recusa apagar disciplina com módulo dentro, no mesmo espírito de
-- admin_delete_modulo: excluir em cascata leva conteúdo junto sem ninguém ver.
CREATE OR REPLACE FUNCTION academia.admin_delete_disciplina(p_disciplina_id uuid)
 RETURNS text
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_modulos int;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode excluir disciplinas';
  END IF;

  SELECT count(*) INTO v_modulos FROM academia.modulos m
   WHERE m.disciplina_id = p_disciplina_id AND m.deleted_at IS NULL;
  IF v_modulos > 0 THEN
    RAISE EXCEPTION 'Disciplina ainda tem % módulo(s). Mova ou remova antes de excluir.', v_modulos;
  END IF;

  -- Arquiva em vez de apagar: é a mesma escolha das aulas e módulos, e o que
  -- permite recuperar conteúdo removido por engano.
  UPDATE academia.disciplinas SET deleted_at = now(), is_published = false
   WHERE id = p_disciplina_id;
  RETURN 'arquivada';
END;
$$;

GRANT EXECUTE ON FUNCTION academia.admin_reorder_disciplinas(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION academia.admin_delete_disciplina(uuid) TO authenticated;
