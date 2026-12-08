-- Academia — disciplinas, parte 2 de 2: a camada acima do módulo e a cadeia de
-- liberação que passa a exigir prova.
-- (a parte 1, 20260822120000, cria o valor 'disciplina' no enum — ver o porquê
--  da separação lá.)

-- ===========================================================================
-- 1. A tabela
-- ===========================================================================
CREATE TABLE IF NOT EXISTS academia.disciplinas (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title        text NOT NULL,
  subtitle     text,
  description  text,
  cover_url    text,
  sort_order   integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  deleted_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  created_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE academia.disciplinas IS
  'Camada acima do módulo. Disciplina → módulos → aulas. A prova da disciplina '
  'é o que libera a disciplina seguinte.';

ALTER TABLE academia.disciplinas ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'academia' AND tablename = 'disciplinas'
       AND policyname = 'academia_disciplina_read'
  ) THEN
    -- Mesma regra dos módulos: aluno com acesso lê o que está publicado; staff
    -- lê tudo, inclusive rascunho, porque é quem monta o curso.
    CREATE POLICY academia_disciplina_read ON academia.disciplinas
      FOR SELECT USING (
        (is_published AND deleted_at IS NULL AND academia.has_access(auth.uid()))
        OR academia.is_staff()
      );
    CREATE POLICY academia_disciplina_write ON academia.disciplinas
      FOR ALL USING (academia.is_admin()) WITH CHECK (academia.is_admin());
  END IF;
END;
$$;

GRANT SELECT ON academia.disciplinas TO authenticated;
GRANT INSERT, UPDATE, DELETE ON academia.disciplinas TO authenticated;

-- ===========================================================================
-- 2. Todo módulo passa a morar numa disciplina
-- ===========================================================================
ALTER TABLE academia.modulos
  ADD COLUMN IF NOT EXISTS disciplina_id uuid REFERENCES academia.disciplinas(id) ON DELETE RESTRICT;

-- Backfill: o conteúdo que já existe ganha uma casa antes de a coluna virar
-- obrigatória. O nome é provisório de propósito — quem conhece o curso renomeia
-- no admin; o que a migração não pode fazer é deixar módulo órfão.
DO $$
DECLARE v_disciplina uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM academia.modulos WHERE disciplina_id IS NULL) THEN
    SELECT id INTO v_disciplina FROM academia.disciplinas
     WHERE title = 'Academia Empresarial do Gestor' LIMIT 1;

    IF v_disciplina IS NULL THEN
      INSERT INTO academia.disciplinas (title, subtitle, sort_order, is_published)
      VALUES ('Academia Empresarial do Gestor',
              'Disciplina criada na migração — renomeie no painel de conteúdo',
              0, true)
      RETURNING id INTO v_disciplina;
    END IF;

    UPDATE academia.modulos SET disciplina_id = v_disciplina WHERE disciplina_id IS NULL;
  END IF;
END;
$$;

ALTER TABLE academia.modulos ALTER COLUMN disciplina_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS academia_modulos_disciplina_idx
  ON academia.modulos (disciplina_id, sort_order);

-- A ordem do módulo passa a ser única DENTRO da disciplina, não no curso todo.
--
-- `uq_academia_modulos_sort` era global — fazia sentido quando existia uma
-- lista só de módulos. Com disciplinas, o módulo 1 da disciplina A e o módulo 1
-- da disciplina B têm ambos sort_order 0, e a trava global recusaria o segundo
-- com "duplicate key". Foi exatamente o que aconteceu ao montar o primeiro
-- cenário de teste.
DROP INDEX IF EXISTS academia.uq_academia_modulos_sort;
CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_modulos_sort
  ON academia.modulos (disciplina_id, sort_order) WHERE deleted_at IS NULL;

-- Disciplina segue a mesma regra que o módulo tinha: ordem única na lista dela.
CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_disciplinas_sort
  ON academia.disciplinas (sort_order) WHERE deleted_at IS NULL;

-- ===========================================================================
-- 3. Prova de disciplina
-- ===========================================================================
ALTER TABLE academia.avaliacoes
  ADD COLUMN IF NOT EXISTS disciplina_id uuid REFERENCES academia.disciplinas(id) ON DELETE RESTRICT;

ALTER TABLE academia.avaliacoes DROP CONSTRAINT IF EXISTS ck_academia_avaliacao_escopo;
ALTER TABLE academia.avaliacoes ADD CONSTRAINT ck_academia_avaliacao_escopo CHECK (
     (scope = 'aula'       AND aula_id IS NOT NULL AND kind IN ('exercicio', 'atividade'))
  OR (scope = 'modulo'     AND modulo_id IS NOT NULL AND aula_id IS NULL)
  OR (scope = 'disciplina' AND disciplina_id IS NOT NULL AND modulo_id IS NULL
                           AND aula_id IS NULL AND kind = 'prova')
  OR (scope = 'trilha'     AND modulo_id IS NULL AND aula_id IS NULL AND disciplina_id IS NULL)
);

-- ===========================================================================
-- 5. A cadeia de liberação
-- ===========================================================================
--
-- REGRA QUE ATRAVESSA TUDO: prova que não existe não tranca.
--
-- Se o módulo (ou a disciplina) não tem prova publicada, o portão dele é
-- "todas as aulas concluídas". Sem isso, esquecer de cadastrar uma prova
-- trancaria o curso inteiro para sempre — e o sintoma seria um cadeado sem
-- explicação, com o aluno parado e ninguém sabendo por quê.

/** Aprovado numa avaliação específica. */
CREATE OR REPLACE FUNCTION academia.aprovado_em(p_avaliacao_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM academia.tentativas t
     WHERE t.avaliacao_id = p_avaliacao_id
       AND t.matricula_id = p_matricula_id
       AND t.passed = true
  );
$$;

/** Módulo vencido: aulas todas concluídas e prova aprovada, se houver prova. */
CREATE OR REPLACE FUNCTION academia.modulo_vencido(p_modulo_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_faltando int; v_prova uuid; v_aulas int;
BEGIN
  SELECT count(*) INTO v_aulas
    FROM academia.aulas a
   WHERE a.modulo_id = p_modulo_id AND a.is_published AND a.deleted_at IS NULL;

  -- Módulo sem aula publicada não é "vencido": ele está vazio, e tratar vazio
  -- como concluído abriria o módulo seguinte de graça.
  IF v_aulas = 0 THEN RETURN false; END IF;

  SELECT count(*) INTO v_faltando
    FROM academia.aulas a
   WHERE a.modulo_id = p_modulo_id AND a.is_published AND a.deleted_at IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM academia.aula_completions c
        WHERE c.aula_id = a.id AND c.matricula_id = p_matricula_id
     );
  IF v_faltando > 0 THEN RETURN false; END IF;

  SELECT av.id INTO v_prova
    FROM academia.avaliacoes av
   WHERE av.scope = 'modulo' AND av.kind = 'prova'
     AND av.modulo_id = p_modulo_id AND av.is_published
   ORDER BY av.sort_order LIMIT 1;

  IF v_prova IS NULL THEN RETURN true; END IF;
  RETURN academia.aprovado_em(v_prova, p_matricula_id);
END;
$$;

/** Disciplina vencida: todos os módulos vencidos e prova aprovada, se houver. */
CREATE OR REPLACE FUNCTION academia.disciplina_vencida(p_disciplina_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_modulos int; v_pendentes int; v_prova uuid;
BEGIN
  SELECT count(*) INTO v_modulos
    FROM academia.modulos m
   WHERE m.disciplina_id = p_disciplina_id AND m.is_published AND m.deleted_at IS NULL;
  IF v_modulos = 0 THEN RETURN false; END IF;

  SELECT count(*) INTO v_pendentes
    FROM academia.modulos m
   WHERE m.disciplina_id = p_disciplina_id AND m.is_published AND m.deleted_at IS NULL
     AND NOT academia.modulo_vencido(m.id, p_matricula_id);
  IF v_pendentes > 0 THEN RETURN false; END IF;

  SELECT av.id INTO v_prova
    FROM academia.avaliacoes av
   WHERE av.scope = 'disciplina' AND av.kind = 'prova'
     AND av.disciplina_id = p_disciplina_id AND av.is_published
   ORDER BY av.sort_order LIMIT 1;

  IF v_prova IS NULL THEN RETURN true; END IF;
  RETURN academia.aprovado_em(v_prova, p_matricula_id);
END;
$$;

/** A disciplina abre quando a anterior está vencida. A primeira abre sempre. */
CREATE OR REPLACE FUNCTION academia.disciplina_liberada(p_disciplina_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_anterior uuid; v_ordem int;
BEGIN
  SELECT sort_order INTO v_ordem FROM academia.disciplinas WHERE id = p_disciplina_id;
  IF v_ordem IS NULL THEN RETURN false; END IF;

  SELECT d.id INTO v_anterior
    FROM academia.disciplinas d
   WHERE d.is_published AND d.deleted_at IS NULL
     AND (d.sort_order, d.id) < (v_ordem, p_disciplina_id)
   ORDER BY d.sort_order DESC, d.id DESC
   LIMIT 1;

  IF v_anterior IS NULL THEN RETURN true; END IF;
  RETURN academia.disciplina_vencida(v_anterior, p_matricula_id);
END;
$$;

/** O módulo abre com a disciplina liberada e o módulo anterior vencido. */
CREATE OR REPLACE FUNCTION academia.modulo_liberado(p_modulo_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_disciplina uuid; v_ordem int; v_anterior uuid;
BEGIN
  SELECT disciplina_id, sort_order INTO v_disciplina, v_ordem
    FROM academia.modulos WHERE id = p_modulo_id;
  IF v_disciplina IS NULL THEN RETURN false; END IF;

  IF NOT academia.disciplina_liberada(v_disciplina, p_matricula_id) THEN
    RETURN false;
  END IF;

  SELECT m.id INTO v_anterior
    FROM academia.modulos m
   WHERE m.disciplina_id = v_disciplina AND m.is_published AND m.deleted_at IS NULL
     AND (m.sort_order, m.id) < (v_ordem, p_modulo_id)
   ORDER BY m.sort_order DESC, m.id DESC
   LIMIT 1;

  IF v_anterior IS NULL THEN RETURN true; END IF;
  RETURN academia.modulo_vencido(v_anterior, p_matricula_id);
END;
$$;

-- A porta de entrada continua sendo esta, porque é ela que as RPCs de progresso
-- consultam. O que mudou é que agora ela pergunta pelo módulo antes: dentro do
-- módulo o avanço segue aula a aula, mas o módulo só abre pela cadeia acima.
CREATE OR REPLACE FUNCTION academia.is_aula_unlocked(p_aula_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_modulo uuid; v_proxima uuid;
BEGIN
  -- Já concluída: sempre acessível. Rever aula não é privilégio.
  IF EXISTS (
    SELECT 1 FROM academia.aula_completions c
     WHERE c.aula_id = p_aula_id AND c.matricula_id = p_matricula_id
  ) THEN
    RETURN true;
  END IF;

  SELECT modulo_id INTO v_modulo FROM academia.aulas WHERE id = p_aula_id;
  IF v_modulo IS NULL THEN RETURN false; END IF;

  IF NOT academia.modulo_liberado(v_modulo, p_matricula_id) THEN
    RETURN false;
  END IF;

  -- Dentro do módulo liberado: a primeira ainda não concluída.
  SELECT a.id INTO v_proxima
    FROM academia.aulas a
   WHERE a.modulo_id = v_modulo AND a.is_published AND a.deleted_at IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM academia.aula_completions c
        WHERE c.aula_id = a.id AND c.matricula_id = p_matricula_id
     )
   ORDER BY a.sort_order, a.created_at
   LIMIT 1;

  RETURN v_proxima = p_aula_id;
END;
$$;

COMMENT ON FUNCTION academia.is_aula_unlocked IS
  'Bloqueio sequencial obrigatório, agora em três níveis: disciplina → módulo → aula. '
  'É o servidor que decide — as RPCs de progresso validam por esta função.';

GRANT EXECUTE ON FUNCTION academia.aprovado_em(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION academia.modulo_vencido(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION academia.modulo_liberado(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION academia.disciplina_vencida(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION academia.disciplina_liberada(uuid, uuid) TO authenticated;

-- ===========================================================================
-- 6. A ordem canônica agora tem três níveis
-- ===========================================================================
-- Vem DEPOIS das funções de propósito. `CREATE OR REPLACE VIEW` não aceita
-- mudar nome nem ordem de coluna, então a view precisa cair e voltar — e a
-- versão anterior de `is_aula_unlocked` era `LANGUAGE sql`, o que cria
-- dependência real do Postgres sobre ela. Se o DROP viesse antes, ou falharia,
-- ou levaria a função junto com CASCADE. Substituindo a função primeiro (a
-- nova é plpgsql, cujo corpo não gera dependência), a view fica livre para ser
-- recriada.
DROP VIEW IF EXISTS academia.aulas_ordenadas;

CREATE VIEW academia.aulas_ordenadas
WITH (security_invoker = true) AS
SELECT a.id AS aula_id,
       a.modulo_id,
       m.disciplina_id,
       d.sort_order AS disciplina_ordem,
       m.sort_order AS modulo_ordem,
       a.sort_order AS aula_ordem,
       row_number() OVER (ORDER BY d.sort_order, m.sort_order, a.sort_order, a.created_at) AS ordem_global
  FROM academia.aulas a
  JOIN academia.modulos m ON m.id = a.modulo_id
  JOIN academia.disciplinas d ON d.id = m.disciplina_id
 WHERE a.deleted_at IS NULL AND m.deleted_at IS NULL AND d.deleted_at IS NULL
   AND a.is_published AND m.is_published AND d.is_published;

COMMENT ON VIEW academia.aulas_ordenadas IS
  'Ordem canônica das aulas publicadas, agora em três níveis: disciplina → módulo → aula.';

GRANT SELECT ON academia.aulas_ordenadas TO authenticated, anon, service_role;
