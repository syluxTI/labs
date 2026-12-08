-- Exclusão de usuário "custe o que custar" (Hub › Usuários › lixeira).
--
-- O `auth.admin.deleteUser` falha com 23503 sempre que sobra uma linha
-- apontando para auth.users(id) / shared.profiles(id) por uma FK sem ON DELETE
-- (NO ACTION) ou RESTRICT — hoje: academia.matriculas (+ as 6 tabelas que
-- dependem da matrícula com RESTRICT), academia.meetings, core.booking_tokens,
-- core.engagement_participants, core.engagements.owner_user_id,
-- core.nps_responses, core.meetings.consultant_user_id e
-- public.consulting_sessions.consultant_id. A edge function `delete-user`
-- devolvia só "Falha ao remover usuário", sem dizer qual.
--
-- `public.purge_user_references(uuid)` descobre essas FKs no catálogo (não é
-- lista fixa: tabela nova com FK sem cascade entra sozinha) e, numa transação:
--   - coluna nullable  → UPDATE ... SET col = NULL (o registro fica, sem a pessoa);
--   - coluna NOT NULL  → DELETE das linhas, depois de limpar recursivamente o
--                        que depende delas com RESTRICT/NO ACTION (ex.: a
--                        matrícula da Academia e suas tentativas/aulas/logs);
--   - FK ON DELETE CASCADE → só desce para limpar netos com RESTRICT (o banco
--                        apaga o filho em cascata na hora do deleteUser).
-- Devolve um resumo {"schema.tabela.coluna": n} do que mexeu.
--
-- Só service_role chama (a edge function, logo antes do deleteUser). Não é
-- chamada pelo fluxo de equipe antes do `offboard_staff_user` — as travas de
-- lá (último admin, reunião futura, dono(a) de engajamento) continuam valendo;
-- a limpeza entra DEPOIS, só para o que a herança não cobre.

CREATE OR REPLACE FUNCTION public._purge_dependents(
  p_rel   regclass,
  p_col   name,
  p_ids   uuid[],
  p_depth integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'pg_temp'
AS $$
DECLARE
  fk        record;
  v_child   regclass;
  v_colname name;
  v_nullable boolean;
  v_pk      name;
  v_ids     uuid[];
  v_n       integer;
  v_resumo  jsonb := '{}'::jsonb;
  v_sub     jsonb;
BEGIN
  IF p_ids IS NULL OR cardinality(p_ids) = 0 THEN
    RETURN v_resumo;
  END IF;
  IF p_depth > 8 THEN
    RAISE EXCEPTION 'purge_user_references: profundidade de FKs acima de 8 em %', p_rel;
  END IF;

  FOR fk IN
    SELECT c.oid AS conoid,
           c.conrelid,
           c.confdeltype,
           c.conkey[1]  AS child_attnum,
           c.confkey[1] AS parent_attnum
      FROM pg_constraint c
     WHERE c.contype = 'f'
       AND c.confrelid = p_rel
       AND cardinality(c.conkey) = 1
       AND c.confdeltype IN ('a', 'r', 'c')
     ORDER BY c.conrelid::regclass::text
  LOOP
    -- Só FKs que apontam para a coluna pedida (id).
    IF (SELECT a.attname FROM pg_attribute a WHERE a.attrelid = p_rel AND a.attnum = fk.parent_attnum) <> p_col THEN
      CONTINUE;
    END IF;

    v_child := fk.conrelid::regclass;
    SELECT a.attname, NOT a.attnotnull
      INTO v_colname, v_nullable
      FROM pg_attribute a
     WHERE a.attrelid = fk.conrelid AND a.attnum = fk.child_attnum;

    -- PK de coluna única do filho (para descer um nível). Sem isso, não desce.
    SELECT a.attname INTO v_pk
      FROM pg_index i
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
     WHERE i.indrelid = fk.conrelid AND i.indisprimary AND i.indnkeyatts = 1
       AND a.atttypid = 'uuid'::regtype;

    IF fk.confdeltype = 'c' THEN
      -- Cascata: o banco apaga o filho; só garante que os netos não travem.
      IF v_pk IS NOT NULL AND fk.conrelid <> p_rel THEN
        EXECUTE format('SELECT array_agg(%I) FROM %s WHERE %I = ANY($1)', v_pk, v_child, v_colname)
          INTO v_ids USING p_ids;
        v_sub := public._purge_dependents(v_child, v_pk, v_ids, p_depth + 1);
        v_resumo := v_resumo || v_sub;
      END IF;
      CONTINUE;
    END IF;

    IF v_nullable THEN
      EXECUTE format('UPDATE %s SET %I = NULL WHERE %I = ANY($1)', v_child, v_colname, v_colname)
        USING p_ids;
      GET DIAGNOSTICS v_n = ROW_COUNT;
      IF v_n > 0 THEN
        v_resumo := v_resumo || jsonb_build_object(format('%s.%s (anulado)', v_child, v_colname), v_n);
      END IF;
    ELSE
      IF v_pk IS NOT NULL AND fk.conrelid <> p_rel THEN
        EXECUTE format('SELECT array_agg(%I) FROM %s WHERE %I = ANY($1)', v_pk, v_child, v_colname)
          INTO v_ids USING p_ids;
        v_sub := public._purge_dependents(v_child, v_pk, v_ids, p_depth + 1);
        v_resumo := v_resumo || v_sub;
      END IF;
      EXECUTE format('DELETE FROM %s WHERE %I = ANY($1)', v_child, v_colname) USING p_ids;
      GET DIAGNOSTICS v_n = ROW_COUNT;
      IF v_n > 0 THEN
        v_resumo := v_resumo || jsonb_build_object(format('%s.%s (apagado)', v_child, v_colname), v_n);
      END IF;
    END IF;
  END LOOP;

  RETURN v_resumo;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_user_references(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'pg_temp'
AS $$
DECLARE
  v_resumo jsonb;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Informe o usuário.';
  END IF;
  -- shared.profiles cai em cascata de auth.users, mas o que aponta para o
  -- perfil com RESTRICT (consulting_sessions.consultant_id) travaria a
  -- cascata — por isso os dois.
  v_resumo := public._purge_dependents('shared.profiles'::regclass, 'id', ARRAY[p_user_id])
           || public._purge_dependents('auth.users'::regclass, 'id', ARRAY[p_user_id]);
  RETURN v_resumo;
END;
$$;

REVOKE ALL ON FUNCTION public._purge_dependents(regclass, name, uuid[], integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.purge_user_references(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_user_references(uuid) TO service_role;

COMMENT ON FUNCTION public.purge_user_references(uuid) IS
  'Remove/anula toda linha que impediria apagar o usuário do auth (FKs NO ACTION/RESTRICT para auth.users e shared.profiles, recursivo). Chamada pela edge function delete-user logo antes do auth.admin.deleteUser. Devolve {"schema.tabela.coluna": n}.';
