-- Reordenar módulos quebrava assim que a segunda disciplina ganhasse um módulo.
--
-- `reorder_modulos(p_ids)` foi escrita quando módulo era uma lista PLANA, antes
-- das disciplinas existirem. Ela exige que o array cubra TODOS os módulos
-- ativos do produto:
--
--   IF v_total <> coalesce(array_length(p_ids, 1), 0) THEN
--     RAISE EXCEPTION 'Reordenação parcial: ...'
--
-- Mas a tela sempre mandou só os módulos da disciplina selecionada — a lista
-- que ela arrasta é filtrada por `disciplinaSelecionadaId`. Enquanto existiu
-- uma disciplina só, os dois números batiam e ninguém percebeu. Com módulos em
-- duas disciplinas, arrastar em QUALQUER uma delas passa a levantar
-- "Reordenação parcial" e a ordem não salva.
--
-- Foi encontrado ao investigar a criação de módulo (#238) — mesma origem: a
-- migração das disciplinas acrescentou um nível e as funções anteriores não
-- ficaram sabendo.
--
-- A correção é escopar por disciplina, que é como a unicidade já está definida
-- desde aquela migração:
--
--   UNIQUE (disciplina_id, sort_order) WHERE deleted_at IS NULL
--
-- `_renumber_modulos` não muda: ela já numera 0..N-1 dentro do array que
-- recebe, em duas fases (negativo e depois positivo) para não colidir com a
-- unique no meio do caminho. Numerar um subconjunto sempre foi seguro; o que
-- estava errado era só a checagem de cobertura.

-- A assinatura muda, então a antiga sai. Mantê-la deixaria duas funções de
-- mesmo nome no schema, e a errada é justamente a que o PostgREST resolveria
-- para uma chamada com `p_ids` sozinho.
DROP FUNCTION IF EXISTS academia.reorder_modulos(uuid[]);

CREATE OR REPLACE FUNCTION academia.reorder_modulos(
  p_disciplina_id uuid,
  p_ids           uuid[]
) RETURNS TABLE (id uuid, sort_order integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_total integer; v_recebidos integer; v_distintos integer; v_fora integer;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar módulos';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM academia.disciplinas d
                  WHERE d.id = p_disciplina_id AND d.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Disciplina % não encontrada ou arquivada', p_disciplina_id;
  END IF;

  v_recebidos := coalesce(array_length(p_ids, 1), 0);

  -- Cobertura DENTRO da disciplina. Continua impedindo o que a checagem antiga
  -- impedia — duas abas abertas gravando ordens parciais conflitantes, com a
  -- última a salvar levando os ausentes para o limbo —, só que no escopo certo.
  SELECT count(*) INTO v_total FROM academia.modulos m
   WHERE m.disciplina_id = p_disciplina_id AND m.deleted_at IS NULL;
  IF v_total <> v_recebidos THEN
    RAISE EXCEPTION 'Reordenação parcial: recebi % ids para % módulos ativos desta disciplina. Recarregue a página.',
      v_recebidos, v_total;
  END IF;

  -- Id repetido passaria pela contagem acima e numeraria o mesmo módulo duas
  -- vezes, deixando outro com a ordem antiga — corrupção silenciosa.
  SELECT count(DISTINCT x.mid) INTO v_distintos FROM unnest(p_ids) AS x(mid);
  IF v_distintos <> v_recebidos THEN
    RAISE EXCEPTION 'Reordenação com id repetido: % ids, % distintos.', v_recebidos, v_distintos;
  END IF;

  -- Id de OUTRA disciplina passaria pela contagem e receberia uma ordem da
  -- sequência desta, atropelando a ordem da disciplina dele — ou colidindo com
  -- a unique de lá. Sem esta checagem, o estrago não apareceria na tela em que
  -- foi causado.
  SELECT count(*) INTO v_fora FROM unnest(p_ids) AS x(mid)
   WHERE NOT EXISTS (SELECT 1 FROM academia.modulos m
                      WHERE m.id = x.mid
                        AND m.disciplina_id = p_disciplina_id
                        AND m.deleted_at IS NULL);
  IF v_fora > 0 THEN
    RAISE EXCEPTION 'Reordenação recebeu % módulo(s) que não são desta disciplina.', v_fora;
  END IF;

  PERFORM academia._renumber_modulos(p_ids);

  RETURN QUERY
  SELECT m.id, m.sort_order FROM academia.modulos m
   WHERE m.disciplina_id = p_disciplina_id AND m.deleted_at IS NULL
   ORDER BY m.sort_order;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.reorder_modulos(uuid, uuid[]) TO authenticated, service_role;
