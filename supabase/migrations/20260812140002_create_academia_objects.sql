-- Academia do Gestor — passo 3/4: objetos do schema.
--
-- Bloco 1: catálogo (modulos/aulas/materiais), matrícula, progresso do aluno com
-- bloqueio sequencial NO SERVIDOR, e o log imutável de trajetória.
--
-- As tabelas de avaliação (avaliacoes/questoes/tentativas/respostas) nascem aqui
-- VAZIAS e sem RPC/UI — o Bloco 2 as liga. Elas entram agora porque a forma das
-- FKs delas não é adicionável depois sem migração destrutiva: `respostas.
-- tentativa_id NOT NULL` não se adiciona a tabela com dados, e `avaliacoes.
-- aula_id ON DELETE RESTRICT` mudaria retroativamente a semântica de excluir uma
-- aula. Tabela vazia custa ~zero.
--
-- check_function_bodies=false porque as funções abaixo referenciam tabelas
-- criadas mais adiante no mesmo arquivo (mesmo padrão de
-- 20260617120002_create_salus_objects.sql).
SET check_function_bodies = false;

-- ===========================================================================
-- 1. Enums
-- ===========================================================================

DO $$ BEGIN
  CREATE TYPE academia.material_kind AS ENUM ('pratico', 'livro', 'apoio', 'gabarito');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE academia.avaliacao_scope AS ENUM ('aula', 'modulo', 'trilha');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE academia.avaliacao_kind AS ENUM ('exercicio', 'prova');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE academia.tentativa_status AS ENUM ('em_andamento', 'submetida', 'corrigida', 'anulada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE academia.matricula_status AS ENUM ('ativa', 'pausada', 'concluida', 'cancelada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ===========================================================================
-- 2. Helpers de acesso
-- ===========================================================================

CREATE OR REPLACE FUNCTION academia.has_access(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'shared', 'public', 'pg_temp'
AS $$
  SELECT _user_id IS NOT NULL
     AND (
       shared.has_active_entitlement(_user_id, 'academia'::public.product_name)
       OR EXISTS (
         SELECT 1 FROM shared.user_roles_v2 r
          WHERE r.user_id = _user_id AND r.product = 'academia'::public.product_name
       )
       OR public.is_internal_staff(_user_id)
     );
$$;

CREATE OR REPLACE FUNCTION academia.has_access()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'shared', 'public', 'pg_temp'
AS $$
  SELECT academia.has_access(auth.uid());
$$;

CREATE OR REPLACE FUNCTION academia.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'shared', 'public', 'pg_temp'
AS $$
  SELECT auth.uid() IS NOT NULL
     AND (
       public.has_role(auth.uid(), 'admin'::public.app_role)
       OR shared.has_role_v2(auth.uid(), 'academia'::public.product_name, 'admin'::shared.app_role_v2)
     );
$$;

CREATE OR REPLACE FUNCTION academia.my_matricula_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'shared', 'public', 'pg_temp'
AS $$
  SELECT m.id FROM academia.matriculas m
   WHERE m.user_id = auth.uid() AND m.status = 'ativa'
   LIMIT 1;
$$;

COMMENT ON FUNCTION academia.has_access(uuid) IS
  'Acesso à Academia: entitlement ativo da empresa do usuário, role própria no produto, ou staff interno.';
COMMENT ON FUNCTION academia.my_matricula_id() IS
  'Matrícula ATIVA do usuário corrente. Índice parcial uq_academia_matricula_ativa garante no máximo uma.';

-- Trigger genérico de updated_at.
CREATE OR REPLACE FUNCTION academia.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ===========================================================================
-- 3. Catálogo
-- ===========================================================================

-- Sem prefixo `trilha_`: o schema já namespaceia.
-- Sem conceito de "programa": o agrupamento por prefixo " | " no título é
-- gambiarra do sync AlpaClass do Vanguard (ver groupByProgram em
-- src/components/trilhas/ModuleCardGrid.tsx). Aqui os módulos são criados à mão
-- pelo admin e `title` é o título, ponto.
CREATE TABLE IF NOT EXISTS academia.modulos (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title                text NOT NULL,
  subtitle             text,
  description          text,
  cover_url            text,
  sort_order           integer NOT NULL DEFAULT 0,
  is_published         boolean NOT NULL DEFAULT false,
  deleted_at           timestamptz,
  panda_folder_id      text,
  alpaclass_content_id bigint,
  alpaclass_module_id  bigint,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  created_by           uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

-- Unicidade da ordem só entre módulos ATIVOS. Precisa ser índice parcial (e não
-- constraint DEFERRABLE) porque a linha soft-deleted continua na tabela: com
-- uma unique total, arquivar um módulo e renumerar os irmãos colide com o
-- próprio arquivado. Como índice parcial não pode ser deferrable, a
-- reordenação é feita em duas fases (ver academia._renumber_modulos).
CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_modulos_sort
  ON academia.modulos (sort_order) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_modulos_alpaclass_module
  ON academia.modulos (alpaclass_module_id) WHERE alpaclass_module_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_academia_modulos_ordem
  ON academia.modulos (sort_order) WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_academia_modulos_touch ON academia.modulos;
CREATE TRIGGER trg_academia_modulos_touch BEFORE UPDATE ON academia.modulos
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();

-- ON DELETE RESTRICT + deleted_at, NÃO cascade.
-- No Vanguard, trilha_aula_completions.aula_id é ON DELETE CASCADE: o admin
-- excluir uma aula destrói o histórico de todos os alunos. Isso colide com o
-- requisito de que toda a trajetória permaneça no banco. Aqui a exclusão passa
-- por academia.admin_delete_aula(), que arquiva em vez de apagar quando há
-- progresso vinculado.
CREATE TABLE IF NOT EXISTS academia.aulas (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  modulo_id           uuid NOT NULL REFERENCES academia.modulos(id) ON DELETE RESTRICT,
  title               text NOT NULL,
  description         text,
  duration            text,
  duration_seconds    integer,
  panda_video_url     text NOT NULL,
  panda_video_id      text,
  thumbnail_url       text,
  sort_order          integer NOT NULL DEFAULT 0,
  is_published        boolean NOT NULL DEFAULT false,
  deleted_at          timestamptz,
  alpaclass_lesson_id bigint,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  created_by          uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

-- Mesma razão de academia.modulos: parcial, para a linha arquivada sair da
-- disputa por sort_order.
CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_aulas_sort
  ON academia.aulas (modulo_id, sort_order) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_aulas_modulo_panda
  ON academia.aulas (modulo_id, panda_video_id) WHERE panda_video_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_aulas_alpaclass_lesson
  ON academia.aulas (alpaclass_lesson_id) WHERE alpaclass_lesson_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_academia_aulas_modulo
  ON academia.aulas (modulo_id, sort_order) WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_academia_aulas_touch ON academia.aulas;
CREATE TRIGGER trg_academia_aulas_touch BEFORE UPDATE ON academia.aulas
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();

-- kind='livro' cobre o livro didático; 'pratico' os materiais práticos;
-- 'gabarito' é material que só o admin enxerga (a policy de SELECT filtra).
CREATE TABLE IF NOT EXISTS academia.materiais (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  modulo_id    uuid NOT NULL REFERENCES academia.modulos(id) ON DELETE RESTRICT,
  aula_id      uuid REFERENCES academia.aulas(id) ON DELETE SET NULL,
  kind         academia.material_kind NOT NULL DEFAULT 'pratico',
  title        text NOT NULL,
  file_path    text NOT NULL UNIQUE,
  file_name    text NOT NULL,
  file_size    bigint,
  mime_type    text NOT NULL DEFAULT 'application/pdf',
  sort_order   integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_academia_materiais_modulo
  ON academia.materiais (modulo_id, kind, sort_order);
CREATE INDEX IF NOT EXISTS idx_academia_materiais_aula
  ON academia.materiais (aula_id) WHERE aula_id IS NOT NULL;

-- ===========================================================================
-- 4. Matrícula e trajetória do aluno
-- ===========================================================================

-- Regra de tenancy: o CATÁLOGO é global e não tem coluna de empresa. As linhas
-- de ALUNO carregam matricula_id (FK) + user_id/company_id desnormalizados,
-- preenchidos por trigger a partir de matriculas — o cliente nunca os escreve.
-- O desnormalizado paga por três motivos: RLS vira `=` em vez de subquery, a
-- trajetória sobrevive à saída da pessoa da empresa, e relatório por empresa
-- vira index scan.
CREATE TABLE IF NOT EXISTS academia.matriculas (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  company_id    uuid NOT NULL REFERENCES shared.companies(id) ON DELETE RESTRICT,
  status        academia.matricula_status NOT NULL DEFAULT 'ativa',
  started_at    timestamptz NOT NULL DEFAULT now(),
  completed_at  timestamptz,
  progresso_pct numeric(5,2) NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_academia_matricula_empresa_user UNIQUE (company_id, user_id)
);

-- Uma matrícula ATIVA por pessoa: remove a ambiguidade de alguém pertencer a
-- duas empresas com o produto liberado.
CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_matricula_ativa
  ON academia.matriculas (user_id) WHERE status = 'ativa';
CREATE INDEX IF NOT EXISTS idx_academia_matriculas_empresa
  ON academia.matriculas (company_id, status);

DROP TRIGGER IF EXISTS trg_academia_matriculas_touch ON academia.matriculas;
CREATE TRIGGER trg_academia_matriculas_touch BEFORE UPDATE ON academia.matriculas
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();

-- Preenche user_id/company_id a partir da matrícula referenciada.
CREATE OR REPLACE FUNCTION academia.fill_matricula_denorm()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  SELECT m.user_id, m.company_id INTO NEW.user_id, NEW.company_id
    FROM academia.matriculas m WHERE m.id = NEW.matricula_id;
  IF NEW.user_id IS NULL THEN
    RAISE EXCEPTION 'Matrícula % não encontrada', NEW.matricula_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS academia.aula_completions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aula_id       uuid NOT NULL REFERENCES academia.aulas(id) ON DELETE RESTRICT,
  matricula_id  uuid NOT NULL REFERENCES academia.matriculas(id) ON DELETE RESTRICT,
  user_id       uuid NOT NULL,
  company_id    uuid NOT NULL,
  completed_at  timestamptz NOT NULL DEFAULT now(),
  attempts_used smallint NOT NULL DEFAULT 0,
  CONSTRAINT uq_academia_completion UNIQUE (aula_id, matricula_id)
);

CREATE INDEX IF NOT EXISTS idx_academia_completions_matricula
  ON academia.aula_completions (matricula_id);
CREATE INDEX IF NOT EXISTS idx_academia_completions_empresa
  ON academia.aula_completions (company_id, completed_at DESC);

DROP TRIGGER IF EXISTS trg_academia_completions_denorm ON academia.aula_completions;
CREATE TRIGGER trg_academia_completions_denorm BEFORE INSERT ON academia.aula_completions
  FOR EACH ROW EXECUTE FUNCTION academia.fill_matricula_denorm();

CREATE TABLE IF NOT EXISTS academia.aula_video_progress (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aula_id               uuid NOT NULL REFERENCES academia.aulas(id) ON DELETE RESTRICT,
  matricula_id          uuid NOT NULL REFERENCES academia.matriculas(id) ON DELETE RESTRICT,
  user_id               uuid NOT NULL,
  company_id            uuid NOT NULL,
  percent_watched       integer NOT NULL DEFAULT 0 CHECK (percent_watched BETWEEN 0 AND 100),
  last_position_seconds integer NOT NULL DEFAULT 0,
  reached_50            boolean NOT NULL DEFAULT false,
  reached_100           boolean NOT NULL DEFAULT false,
  watch_seconds         integer NOT NULL DEFAULT 0,
  first_started_at      timestamptz NOT NULL DEFAULT now(),
  last_updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_academia_video_progress UNIQUE (aula_id, matricula_id)
);

CREATE INDEX IF NOT EXISTS idx_academia_video_progress_matricula
  ON academia.aula_video_progress (matricula_id);

DROP TRIGGER IF EXISTS trg_academia_video_progress_denorm ON academia.aula_video_progress;
CREATE TRIGGER trg_academia_video_progress_denorm BEFORE INSERT ON academia.aula_video_progress
  FOR EACH ROW EXECUTE FUNCTION academia.fill_matricula_denorm();

-- Log imutável da trajetória. Sem policy de UPDATE nem DELETE: RLS nega por
-- omissão, então nem admin apaga via API (só service_role).
-- É o que faz "toda a trajetória fica gravada" ser propriedade de plataforma:
-- os blocos futuros (chat, reuniões, atas, evolução) não precisam de migração
-- aqui — só passam a inserir com um event_type novo.
CREATE TABLE IF NOT EXISTS academia.atividade_log (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  matricula_id uuid REFERENCES academia.matriculas(id) ON DELETE RESTRICT,
  user_id      uuid NOT NULL,
  company_id   uuid NOT NULL,
  event_type   text NOT NULL,
  ref_schema   text,
  ref_table    text,
  ref_id       uuid,
  payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_academia_log_matricula
  ON academia.atividade_log (matricula_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_academia_log_empresa
  ON academia.atividade_log (company_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_academia_log_tipo
  ON academia.atividade_log (event_type, occurred_at DESC);

CREATE OR REPLACE FUNCTION academia.log_evento(
  p_matricula_id uuid,
  p_event_type   text,
  p_ref_table    text DEFAULT NULL,
  p_ref_id       uuid DEFAULT NULL,
  p_payload      jsonb DEFAULT '{}'::jsonb
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_user uuid; v_company uuid;
BEGIN
  SELECT m.user_id, m.company_id INTO v_user, v_company
    FROM academia.matriculas m WHERE m.id = p_matricula_id;
  IF v_user IS NULL THEN RETURN; END IF;

  INSERT INTO academia.atividade_log
    (matricula_id, user_id, company_id, event_type, ref_schema, ref_table, ref_id, payload)
  VALUES
    (p_matricula_id, v_user, v_company, p_event_type, 'academia', p_ref_table, p_ref_id, p_payload);
END;
$$;

-- ===========================================================================
-- 5. Avaliações — DDL reservada para o Bloco 2 (sem RPC nem UI aqui)
-- ===========================================================================

-- Um motor, três escopos: exercício dentro da videoaula (scope='aula'), prova de
-- módulo (scope='modulo') e prova final da trilha (scope='trilha'). A decisão
-- "prova por módulo ou ao final" fica na UI, sem migração.
CREATE TABLE IF NOT EXISTS academia.avaliacoes (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope              academia.avaliacao_scope NOT NULL,
  kind               academia.avaliacao_kind NOT NULL,
  modulo_id          uuid REFERENCES academia.modulos(id) ON DELETE RESTRICT,
  aula_id            uuid REFERENCES academia.aulas(id) ON DELETE RESTRICT,
  title              text NOT NULL,
  description        text,
  instructions       text,
  -- scope='aula': exercício disparado DENTRO do vídeo. Isto é UX, não gate — o
  -- gate real é academia.mark_aula_complete() exigir tentativa aprovada.
  trigger_at_seconds integer,
  trigger_at_percent smallint CHECK (trigger_at_percent BETWEEN 0 AND 100),
  blocks_video       boolean NOT NULL DEFAULT true,
  passing_score      numeric(5,2),
  max_attempts       smallint,
  time_limit_seconds integer,
  shuffle_questions  boolean NOT NULL DEFAULT false,
  show_feedback      text NOT NULL DEFAULT 'after_submit'
                     CHECK (show_feedback IN ('never', 'after_submit', 'after_pass')),
  is_published       boolean NOT NULL DEFAULT false,
  sort_order         integer NOT NULL DEFAULT 0,
  config             jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  created_by         uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT ck_academia_avaliacao_escopo CHECK (
       (scope = 'aula'   AND aula_id IS NOT NULL AND kind = 'exercicio')
    OR (scope = 'modulo' AND modulo_id IS NOT NULL AND aula_id IS NULL)
    OR (scope = 'trilha' AND modulo_id IS NULL AND aula_id IS NULL)
  ),
  CONSTRAINT ck_academia_avaliacao_trigger CHECK (
    scope <> 'aula' OR num_nonnulls(trigger_at_seconds, trigger_at_percent) = 1
  )
);

-- No máximo UMA prova de trilha publicada. O predicado parcial já restringe o
-- conjunto a (scope='trilha' AND is_published), então basta uma unique sobre
-- is_published — que ali vale sempre true — para limitar a uma linha. Indexar
-- (scope::text) não funciona: o cast de enum para text é STABLE, não IMMUTABLE,
-- e o Postgres recusa a expressão no índice.
CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_prova_trilha
  ON academia.avaliacoes (is_published) WHERE scope = 'trilha' AND is_published;
CREATE INDEX IF NOT EXISTS idx_academia_avaliacoes_aula
  ON academia.avaliacoes (aula_id, sort_order) WHERE aula_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_academia_avaliacoes_modulo
  ON academia.avaliacoes (modulo_id, kind) WHERE modulo_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_academia_avaliacoes_touch ON academia.avaliacoes;
CREATE TRIGGER trg_academia_avaliacoes_touch BEFORE UPDATE ON academia.avaliacoes
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();

CREATE TABLE IF NOT EXISTS academia.questoes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  avaliacao_id uuid NOT NULL REFERENCES academia.avaliacoes(id) ON DELETE CASCADE,
  text         text NOT NULL,
  description  text,
  input_type   text NOT NULL DEFAULT 'radio',
  config       jsonb NOT NULL DEFAULT '{}'::jsonb,
  points       numeric(5,2) NOT NULL DEFAULT 1,
  order_index  integer NOT NULL DEFAULT 0,
  is_required  boolean NOT NULL DEFAULT true,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_academia_questao_ordem UNIQUE (avaliacao_id, order_index) DEFERRABLE INITIALLY DEFERRED
);

COMMENT ON COLUMN academia.questoes.config IS
  'Contrato por input_type. radio: {options:[{id,label}],answer,explanation}; checkbox: {options,answer:[],partial_credit}; textarea: {min_chars,max_chars,placeholder,rubric}; textarea_multi: {parts:[{key,label,min_chars}]}; rating|escala: {min,max,labels}; numero: {answer,tolerance,unit}; ordenar: {options,answer:[]}; upload: {bucket,accept,max_files}. Regra única: config.answer presente => auto-corrigível; ausente => correção manual. NUNCA exposto ao aluno — ver academia.questoes_publicas.';

DROP TRIGGER IF EXISTS trg_academia_questoes_touch ON academia.questoes;
CREATE TRIGGER trg_academia_questoes_touch BEFORE UPDATE ON academia.questoes
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();

CREATE TABLE IF NOT EXISTS academia.tentativas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  avaliacao_id   uuid NOT NULL REFERENCES academia.avaliacoes(id) ON DELETE RESTRICT,
  matricula_id   uuid NOT NULL REFERENCES academia.matriculas(id) ON DELETE RESTRICT,
  user_id        uuid NOT NULL,
  company_id     uuid NOT NULL,
  attempt_number smallint NOT NULL DEFAULT 1,
  status         academia.tentativa_status NOT NULL DEFAULT 'em_andamento',
  started_at     timestamptz NOT NULL DEFAULT now(),
  submitted_at   timestamptz,
  graded_at      timestamptz,
  score          numeric(5,2),
  max_score      numeric(5,2),
  passed         boolean,
  graded_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  -- Congela o enunciado no momento da tentativa: sem isso, o admin editar uma
  -- questão depois torna as provas antigas ininteligíveis.
  snapshot       jsonb,
  CONSTRAINT uq_academia_tentativa UNIQUE (avaliacao_id, matricula_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_academia_tentativas_matricula
  ON academia.tentativas (matricula_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_academia_tentativas_empresa
  ON academia.tentativas (company_id, status);

DROP TRIGGER IF EXISTS trg_academia_tentativas_denorm ON academia.tentativas;
CREATE TRIGGER trg_academia_tentativas_denorm BEFORE INSERT ON academia.tentativas
  FOR EACH ROW EXECUTE FUNCTION academia.fill_matricula_denorm();

-- attempt_number em vez de UNIQUE(questao,user): vanguard.trilhas_responses
-- sobrescreve a resposta anterior, e por isso precisou do bolt-on
-- trilhas_responses_archive + admin_reset_trilhas. Aqui nada é sobrescrito.
CREATE TABLE IF NOT EXISTS academia.respostas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tentativa_id   uuid NOT NULL REFERENCES academia.tentativas(id) ON DELETE RESTRICT,
  questao_id     uuid NOT NULL REFERENCES academia.questoes(id) ON DELETE RESTRICT,
  value          jsonb NOT NULL,
  is_correct     boolean,
  points_awarded numeric(5,2),
  feedback       text,
  answered_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_academia_resposta UNIQUE (tentativa_id, questao_id)
);

CREATE INDEX IF NOT EXISTS idx_academia_respostas_tentativa
  ON academia.respostas (tentativa_id);

-- ===========================================================================
-- 6. Ordem canônica e bloqueio sequencial NO SERVIDOR
-- ===========================================================================

-- O cliente consome ordem_global daqui em vez de recalcular um flatMap local
-- (é o que buildAulaLockStatus faz no Vanguard, src/hooks/useTrilhas.ts:509),
-- assim TS e SQL não podem divergir por construção.
CREATE OR REPLACE VIEW academia.aulas_ordenadas
WITH (security_invoker = true) AS
SELECT a.id AS aula_id,
       a.modulo_id,
       m.sort_order AS modulo_ordem,
       a.sort_order AS aula_ordem,
       row_number() OVER (ORDER BY m.sort_order, a.sort_order, a.created_at) AS ordem_global
  FROM academia.aulas a
  JOIN academia.modulos m ON m.id = a.modulo_id
 WHERE a.deleted_at IS NULL AND m.deleted_at IS NULL
   AND a.is_published AND m.is_published;

COMMENT ON VIEW academia.aulas_ordenadas IS
  'Ordem canônica das aulas publicadas. Fonte única do bloqueio sequencial — o front usa ordem_global, o servidor usa academia.is_aula_unlocked().';

GRANT SELECT ON academia.aulas_ordenadas TO authenticated, anon, service_role;

CREATE OR REPLACE FUNCTION academia.is_aula_unlocked(p_aula_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  -- Liberada sse já concluída, OU é a primeira não concluída da sequência.
  SELECT EXISTS (
           SELECT 1 FROM academia.aula_completions c
            WHERE c.aula_id = p_aula_id AND c.matricula_id = p_matricula_id
         )
      OR p_aula_id = (
           SELECT o.aula_id FROM academia.aulas_ordenadas o
            WHERE NOT EXISTS (
                    SELECT 1 FROM academia.aula_completions c
                     WHERE c.aula_id = o.aula_id AND c.matricula_id = p_matricula_id
                  )
            ORDER BY o.ordem_global
            LIMIT 1
         );
$$;

COMMENT ON FUNCTION academia.is_aula_unlocked IS
  'Bloqueio sequencial obrigatório. Diferente do Vanguard (onde o lock é só client-side e trilha_aulas tem SELECT USING(true)), aqui é o servidor que decide: as RPCs de progresso validam por esta função.';

-- ===========================================================================
-- 7. RPCs do aluno — única porta de escrita do progresso
-- ===========================================================================

CREATE OR REPLACE FUNCTION academia.ensure_matricula()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'shared', 'public', 'pg_temp'
AS $$
DECLARE v_id uuid; v_company uuid; v_count int;
BEGIN
  IF NOT academia.has_access(auth.uid()) THEN
    RAISE EXCEPTION 'Sem acesso à Academia do Gestor';
  END IF;

  v_id := academia.my_matricula_id();
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;

  SELECT count(*), min(uc.company_id) INTO v_count, v_company
    FROM shared.users_companies uc
    JOIN shared.company_entitlements ce
      ON ce.company_id = uc.company_id
     AND ce.product = 'academia'::public.product_name
     AND ce.status IN ('active', 'trialing')
   WHERE uc.user_id = auth.uid();

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Nenhuma empresa com Academia liberada para este usuário';
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Usuário pertence a % empresas com Academia; matrícula precisa ser criada pelo admin', v_count;
  END IF;

  INSERT INTO academia.matriculas (user_id, company_id)
  VALUES (auth.uid(), v_company)
  ON CONFLICT (company_id, user_id) DO UPDATE SET status = 'ativa'
  RETURNING id INTO v_id;

  PERFORM academia.log_evento(v_id, 'matricula_criada', 'matriculas', v_id);
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION academia.upsert_video_progress(
  p_aula_id          uuid,
  p_percent          integer,
  p_position_seconds integer DEFAULT 0
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid; v_clamped integer;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sem matrícula ativa na Academia';
  END IF;

  IF NOT academia.is_aula_unlocked(p_aula_id, v_matricula) THEN
    RAISE EXCEPTION 'Aula bloqueada: conclua as anteriores primeiro';
  END IF;

  v_clamped := GREATEST(0, LEAST(100, COALESCE(p_percent, 0)));

  INSERT INTO academia.aula_video_progress
    (aula_id, matricula_id, percent_watched, last_position_seconds, reached_50, reached_100)
  VALUES
    (p_aula_id, v_matricula, v_clamped, GREATEST(0, COALESCE(p_position_seconds, 0)),
     v_clamped >= 50, v_clamped >= 95)
  ON CONFLICT (aula_id, matricula_id) DO UPDATE SET
    -- Monotônico: voltar o vídeo não derruba o progresso já conquistado.
    percent_watched       = GREATEST(academia.aula_video_progress.percent_watched, EXCLUDED.percent_watched),
    last_position_seconds = EXCLUDED.last_position_seconds,
    reached_50            = academia.aula_video_progress.reached_50 OR EXCLUDED.reached_50,
    reached_100           = academia.aula_video_progress.reached_100 OR EXCLUDED.reached_100,
    last_updated_at       = now();
END;
$$;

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

  -- Bloco 2: exigir aqui tentativa aprovada em toda avaliação scope='aula'
  -- publicada desta aula. Como a completion é a única porta para a próxima
  -- aula, isso torna o exercício obrigatório mesmo se o modal for burlado.

  INSERT INTO academia.aula_completions (aula_id, matricula_id)
  VALUES (p_aula_id, v_matricula)
  ON CONFLICT (aula_id, matricula_id) DO NOTHING;

  PERFORM academia.log_evento(v_matricula, 'aula_concluida', 'aulas', p_aula_id);
END;
$$;

-- ===========================================================================
-- 8. RPCs do admin — reordenação e exclusão segura
-- ===========================================================================

-- Renumeração em DUAS FASES.
--
-- A unique de ordem é um índice parcial, logo NÃO deferrável: o Postgres checa
-- a unicidade linha a linha durante o UPDATE. Trocar duas posições, ou deslocar
-- um bloco contíguo, colide no meio do statement — e a ordem em que as linhas
-- são processadas não é garantida, então a falha é intermitente.
--
-- Fase 1 estaciona todas as linhas envolvidas em valores negativos (nenhuma
-- linha real é negativa); fase 2 grava a ordem final, 0-based, sobre um
-- conjunto agora vazio de valores >= 0.
--
-- As duas fases são DOIS STATEMENTS SEPARADOS, não uma CTE que modifica dados.
-- Com `WITH parked AS (UPDATE ...) UPDATE ...` o Postgres tentaria atualizar a
-- mesma linha duas vezes no mesmo statement — o que ele não suporta: apenas uma
-- das modificações acontece, e não é previsível qual. Na prática, parte das
-- linhas fica presa no valor negativo de estacionamento.
CREATE OR REPLACE FUNCTION academia._renumber_modulos(p_ids uuid[])
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  UPDATE academia.modulos m
     SET sort_order = (-t.ord)::integer
    FROM unnest(p_ids) WITH ORDINALITY AS t(mid, ord)
   WHERE m.id = t.mid;

  UPDATE academia.modulos m
     SET sort_order = (t.ord - 1)::integer, updated_at = now()
    FROM unnest(p_ids) WITH ORDINALITY AS t(mid, ord)
   WHERE m.id = t.mid;
$$;

CREATE OR REPLACE FUNCTION academia._renumber_aulas(p_modulo_id uuid, p_ids uuid[])
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  UPDATE academia.aulas a
     SET sort_order = (-t.ord)::integer
    FROM unnest(p_ids) WITH ORDINALITY AS t(aid, ord)
   WHERE a.id = t.aid;

  UPDATE academia.aulas a
     SET sort_order = (t.ord - 1)::integer, modulo_id = p_modulo_id, updated_at = now()
    FROM unnest(p_ids) WITH ORDINALITY AS t(aid, ord)
   WHERE a.id = t.aid;
$$;

CREATE OR REPLACE FUNCTION academia.reorder_modulos(p_ids uuid[])
 RETURNS TABLE (id uuid, sort_order integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_total integer;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar módulos';
  END IF;

  SELECT count(*) INTO v_total FROM academia.modulos m WHERE m.deleted_at IS NULL;
  -- Cobertura total: impede que duas abas abertas gravem ordens parciais
  -- conflitantes (a última a salvar levaria os módulos ausentes para o limbo).
  IF v_total <> coalesce(array_length(p_ids, 1), 0) THEN
    RAISE EXCEPTION 'Reordenação parcial: recebi % ids para % módulos ativos. Recarregue a página.',
      coalesce(array_length(p_ids, 1), 0), v_total;
  END IF;

  PERFORM academia._renumber_modulos(p_ids);

  RETURN QUERY
  SELECT m.id, m.sort_order FROM academia.modulos m
   WHERE m.deleted_at IS NULL ORDER BY m.sort_order;
END;
$$;

CREATE OR REPLACE FUNCTION academia.reorder_aulas(p_modulo_id uuid, p_ids uuid[])
 RETURNS TABLE (id uuid, sort_order integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_total integer;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar aulas';
  END IF;

  SELECT count(*) INTO v_total FROM academia.aulas a
   WHERE a.modulo_id = p_modulo_id AND a.deleted_at IS NULL;
  IF v_total <> coalesce(array_length(p_ids, 1), 0) THEN
    RAISE EXCEPTION 'Reordenação parcial: recebi % ids para % aulas ativas. Recarregue a página.',
      coalesce(array_length(p_ids, 1), 0), v_total;
  END IF;

  IF EXISTS (
    SELECT 1 FROM unnest(p_ids) AS t(aid)
     WHERE NOT EXISTS (
       SELECT 1 FROM academia.aulas a WHERE a.id = t.aid AND a.modulo_id = p_modulo_id
     )
  ) THEN
    RAISE EXCEPTION 'Há aulas de outro módulo na lista de reordenação';
  END IF;

  PERFORM academia._renumber_aulas(p_modulo_id, p_ids);

  RETURN QUERY
  SELECT a.id, a.sort_order FROM academia.aulas a
   WHERE a.modulo_id = p_modulo_id AND a.deleted_at IS NULL ORDER BY a.sort_order;
END;
$$;

-- Move uma aula para outro módulo (ou para outra posição no mesmo).
-- Em vez de deslocar blocos — que colide com índice parcial não-deferrável —
-- recalcula a lista completa do destino com a aula inserida na posição pedida e
-- renumera destino e origem pelo helper de duas fases.
CREATE OR REPLACE FUNCTION academia.move_aula(
  p_aula_id          uuid,
  p_target_modulo_id uuid,
  p_new_index        integer DEFAULT NULL
) RETURNS TABLE (id uuid, modulo_id uuid, sort_order integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_origem uuid; v_pos integer; v_destino uuid[]; v_origem_ids uuid[];
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode mover aulas';
  END IF;

  SELECT a.modulo_id INTO v_origem FROM academia.aulas a
   WHERE a.id = p_aula_id AND a.deleted_at IS NULL;
  IF v_origem IS NULL THEN RAISE EXCEPTION 'Aula % não encontrada ou arquivada', p_aula_id; END IF;

  IF NOT EXISTS (SELECT 1 FROM academia.modulos m
                  WHERE m.id = p_target_modulo_id AND m.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Módulo destino % não encontrado ou arquivado', p_target_modulo_id;
  END IF;

  -- Lista do destino SEM a aula movida, na ordem atual.
  SELECT coalesce(array_agg(a.id ORDER BY a.sort_order, a.created_at), '{}'::uuid[])
    INTO v_destino
    FROM academia.aulas a
   WHERE a.modulo_id = p_target_modulo_id AND a.deleted_at IS NULL AND a.id <> p_aula_id;

  v_pos := LEAST(GREATEST(coalesce(p_new_index, array_length(v_destino, 1), 0), 0),
                 coalesce(array_length(v_destino, 1), 0));

  -- Insere na posição pedida (arrays do Postgres são 1-based).
  v_destino := v_destino[1:v_pos] || p_aula_id || v_destino[v_pos+1:];

  PERFORM academia._renumber_aulas(p_target_modulo_id, v_destino);

  IF p_target_modulo_id <> v_origem THEN
    SELECT coalesce(array_agg(a.id ORDER BY a.sort_order, a.created_at), '{}'::uuid[])
      INTO v_origem_ids
      FROM academia.aulas a
     WHERE a.modulo_id = v_origem AND a.deleted_at IS NULL;
    IF array_length(v_origem_ids, 1) > 0 THEN
      PERFORM academia._renumber_aulas(v_origem, v_origem_ids);
    END IF;
  END IF;

  RETURN QUERY
  SELECT a.id, a.modulo_id, a.sort_order FROM academia.aulas a WHERE a.id = p_aula_id;
END;
$$;

CREATE OR REPLACE FUNCTION academia.reorder_materiais(p_modulo_id uuid, p_ids uuid[])
 RETURNS TABLE (id uuid, sort_order integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar materiais';
  END IF;

  RETURN QUERY
  UPDATE academia.materiais m
     SET sort_order = t.ord
    FROM unnest(p_ids) WITH ORDINALITY AS t(mid, ord)
   WHERE m.id = t.mid AND m.modulo_id = p_modulo_id
  RETURNING m.id, m.sort_order;
END;
$$;

-- Exclusão segura: apaga de verdade só quando não há trajetória vinculada.
-- Retorna o que aconteceu para a UI conseguir explicar ('deleted' | 'archived').
CREATE OR REPLACE FUNCTION academia.admin_delete_aula(p_aula_id uuid, p_force boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_uso integer; v_modulo uuid;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode excluir aulas';
  END IF;

  SELECT a.modulo_id INTO v_modulo FROM academia.aulas a WHERE a.id = p_aula_id;
  IF v_modulo IS NULL THEN RAISE EXCEPTION 'Aula % não encontrada', p_aula_id; END IF;

  SELECT (SELECT count(*) FROM academia.aula_completions c WHERE c.aula_id = p_aula_id)
       + (SELECT count(*) FROM academia.aula_video_progress p WHERE p.aula_id = p_aula_id)
       + (SELECT count(*) FROM academia.avaliacoes v WHERE v.aula_id = p_aula_id)
    INTO v_uso;

  -- Buracos no sort_order são inofensivos: a ordem que o aluno enxerga vem do
  -- row_number() de academia.aulas_ordenadas, e o próximo drag do admin
  -- renumera tudo contiguamente. Fechar o buraco aqui é que colidiria com a
  -- linha recém-arquivada, que continua na tabela.
  IF v_uso > 0 AND NOT p_force THEN
    UPDATE academia.aulas
       SET deleted_at = now(), is_published = false, updated_at = now()
     WHERE id = p_aula_id;
    RETURN 'archived';
  END IF;

  IF p_force THEN
    DELETE FROM academia.aula_video_progress WHERE aula_id = p_aula_id;
    DELETE FROM academia.aula_completions WHERE aula_id = p_aula_id;
  END IF;

  DELETE FROM academia.aulas WHERE id = p_aula_id;
  RETURN 'deleted';
END;
$$;

CREATE OR REPLACE FUNCTION academia.admin_delete_modulo(p_modulo_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_aulas integer;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode excluir módulos';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM academia.modulos m WHERE m.id = p_modulo_id) THEN
    RAISE EXCEPTION 'Módulo % não encontrado', p_modulo_id;
  END IF;

  SELECT count(*) INTO v_aulas FROM academia.aulas a
   WHERE a.modulo_id = p_modulo_id AND a.deleted_at IS NULL;
  IF v_aulas > 0 THEN
    RAISE EXCEPTION 'Módulo ainda tem % aula(s). Remova ou mova as aulas antes de excluir.', v_aulas;
  END IF;

  -- Idem admin_delete_aula: buraco no sort_order é inofensivo.
  IF EXISTS (SELECT 1 FROM academia.aulas a WHERE a.modulo_id = p_modulo_id)
     OR EXISTS (SELECT 1 FROM academia.materiais mt WHERE mt.modulo_id = p_modulo_id) THEN
    UPDATE academia.modulos
       SET deleted_at = now(), is_published = false, updated_at = now()
     WHERE id = p_modulo_id;
    RETURN 'archived';
  END IF;

  DELETE FROM academia.modulos WHERE id = p_modulo_id;
  RETURN 'deleted';
END;
$$;

-- ===========================================================================
-- 9. View pública das questões — o gabarito NÃO vai para o browser
-- ===========================================================================

-- vanguard.trilhas_questions tem SELECT USING(true) e guarda `answer` dentro do
-- config jsonb: qualquer conta autenticada lê o gabarito inteiro. RLS é
-- row-level e a resposta está DENTRO de um jsonb, então nem column privileges
-- resolvem. Aqui a policy de SELECT em `questoes` é só-admin e o aluno lê esta
-- view, que remove as chaves sensíveis.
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
       (q.config - 'answer' - 'explanation' - 'rubric') AS config
  FROM academia.questoes q
  JOIN academia.avaliacoes a ON a.id = q.avaliacao_id
 WHERE q.is_active AND a.is_published AND academia.has_access();

COMMENT ON VIEW academia.questoes_publicas IS
  'ATENÇÃO: security_invoker = false é INTENCIONAL e necessário. A view roda como owner justamente para contornar a policy só-admin de academia.questoes e devolver ao aluno a questão SEM o gabarito (config - answer - explanation - rubric). Trocar para security_invoker = true faz a view voltar vazia para alunos. Não "consertar".';

GRANT SELECT ON academia.questoes_publicas TO authenticated, service_role;

-- ===========================================================================
-- 10. RLS
-- ===========================================================================

ALTER TABLE academia.modulos              ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.aulas                ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.materiais            ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.matriculas           ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.aula_completions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.aula_video_progress  ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.atividade_log        ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.avaliacoes           ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.questoes             ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.tentativas           ENABLE ROW LEVEL SECURITY;
ALTER TABLE academia.respostas            ENABLE ROW LEVEL SECURITY;

-- Catálogo: aluno com acesso vê só o publicado; admin vê tudo e escreve.
DROP POLICY IF EXISTS academia_modulos_read ON academia.modulos;
CREATE POLICY academia_modulos_read ON academia.modulos FOR SELECT TO authenticated
  USING (academia.is_admin() OR (academia.has_access() AND is_published AND deleted_at IS NULL));
DROP POLICY IF EXISTS academia_modulos_write ON academia.modulos;
CREATE POLICY academia_modulos_write ON academia.modulos FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

DROP POLICY IF EXISTS academia_aulas_read ON academia.aulas;
CREATE POLICY academia_aulas_read ON academia.aulas FOR SELECT TO authenticated
  USING (academia.is_admin() OR (academia.has_access() AND is_published AND deleted_at IS NULL));
DROP POLICY IF EXISTS academia_aulas_write ON academia.aulas;
CREATE POLICY academia_aulas_write ON academia.aulas FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

DROP POLICY IF EXISTS academia_materiais_read ON academia.materiais;
CREATE POLICY academia_materiais_read ON academia.materiais FOR SELECT TO authenticated
  USING (
    academia.is_admin()
    OR (academia.has_access() AND is_published AND kind <> 'gabarito'::academia.material_kind)
  );
DROP POLICY IF EXISTS academia_materiais_write ON academia.materiais;
CREATE POLICY academia_materiais_write ON academia.materiais FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

DROP POLICY IF EXISTS academia_avaliacoes_read ON academia.avaliacoes;
CREATE POLICY academia_avaliacoes_read ON academia.avaliacoes FOR SELECT TO authenticated
  USING (academia.is_admin() OR (academia.has_access() AND is_published));
DROP POLICY IF EXISTS academia_avaliacoes_write ON academia.avaliacoes;
CREATE POLICY academia_avaliacoes_write ON academia.avaliacoes FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

-- questoes: SÓ admin, inclusive no SELECT. O aluno passa por questoes_publicas.
DROP POLICY IF EXISTS academia_questoes_admin ON academia.questoes;
CREATE POLICY academia_questoes_admin ON academia.questoes FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

DROP POLICY IF EXISTS academia_matriculas_read ON academia.matriculas;
CREATE POLICY academia_matriculas_read ON academia.matriculas FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR academia.is_admin()
    OR EXISTS (
      SELECT 1 FROM shared.users_companies uc
       WHERE uc.company_id = academia.matriculas.company_id AND uc.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS academia_matriculas_admin_update ON academia.matriculas;
CREATE POLICY academia_matriculas_admin_update ON academia.matriculas FOR UPDATE TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

-- Linhas de trajetória: leitura própria (ou admin). NENHUMA policy de escrita —
-- RLS nega por omissão e as RPCs SECURITY DEFINER passam por cima. É mais
-- seguro e mais curto que policies WITH CHECK (false).
DROP POLICY IF EXISTS academia_completions_read ON academia.aula_completions;
CREATE POLICY academia_completions_read ON academia.aula_completions FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_admin());

DROP POLICY IF EXISTS academia_video_progress_read ON academia.aula_video_progress;
CREATE POLICY academia_video_progress_read ON academia.aula_video_progress FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_admin());

DROP POLICY IF EXISTS academia_log_read ON academia.atividade_log;
CREATE POLICY academia_log_read ON academia.atividade_log FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_admin());

DROP POLICY IF EXISTS academia_tentativas_read ON academia.tentativas;
CREATE POLICY academia_tentativas_read ON academia.tentativas FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_admin());

DROP POLICY IF EXISTS academia_respostas_read ON academia.respostas;
CREATE POLICY academia_respostas_read ON academia.respostas FOR SELECT TO authenticated
  USING (
    academia.is_admin()
    OR EXISTS (
      SELECT 1 FROM academia.tentativas t
       WHERE t.id = academia.respostas.tentativa_id
         AND t.matricula_id = academia.my_matricula_id()
    )
  );

GRANT ALL ON TABLE academia.modulos, academia.aulas, academia.materiais,
                   academia.matriculas, academia.aula_completions,
                   academia.aula_video_progress, academia.atividade_log,
                   academia.avaliacoes, academia.questoes,
                   academia.tentativas, academia.respostas
  TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION academia.has_access(uuid), academia.has_access(),
                          academia.is_admin(), academia.my_matricula_id(),
                          academia.is_aula_unlocked(uuid, uuid),
                          academia.ensure_matricula(),
                          academia.upsert_video_progress(uuid, integer, integer),
                          academia.mark_aula_complete(uuid),
                          academia.reorder_modulos(uuid[]),
                          academia.reorder_aulas(uuid, uuid[]),
                          academia.move_aula(uuid, uuid, integer),
                          academia.reorder_materiais(uuid, uuid[]),
                          academia.admin_delete_aula(uuid, boolean),
                          academia.admin_delete_modulo(uuid)
  TO authenticated, service_role;

-- Os helpers de renumeração NÃO são SECURITY DEFINER (a RLS de escrita, que é
-- só-admin, continua valendo neles) e não têm gate próprio: só devem ser
-- chamados de dentro das RPCs acima. O ALTER DEFAULT PRIVILEGES do schema os
-- concederia a authenticated por padrão — revogamos explicitamente.
REVOKE ALL ON FUNCTION academia._renumber_modulos(uuid[]) FROM anon, authenticated;
REVOKE ALL ON FUNCTION academia._renumber_aulas(uuid, uuid[]) FROM anon, authenticated;

-- ===========================================================================
-- 11. Bucket de materiais
-- ===========================================================================

-- Privado: leitura por signed URL. 100 MB porque livro didático é bem maior que
-- os ~2 MB dos ebooks do Vanguard.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'academia-materiais',
  'academia-materiais',
  false,
  104857600,
  ARRAY['application/pdf', 'application/epub+zip']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Diferente do bucket do Vanguard (que libera SELECT p/ qualquer authenticated),
-- aqui a leitura passa por academia.has_access().
DROP POLICY IF EXISTS "Academia materiais: read" ON storage.objects;
CREATE POLICY "Academia materiais: read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'academia-materiais' AND academia.has_access());

DROP POLICY IF EXISTS "Academia materiais: admin insert" ON storage.objects;
CREATE POLICY "Academia materiais: admin insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'academia-materiais' AND academia.is_admin());

DROP POLICY IF EXISTS "Academia materiais: admin update" ON storage.objects;
CREATE POLICY "Academia materiais: admin update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'academia-materiais' AND academia.is_admin())
  WITH CHECK (bucket_id = 'academia-materiais' AND academia.is_admin());

DROP POLICY IF EXISTS "Academia materiais: admin delete" ON storage.objects;
CREATE POLICY "Academia materiais: admin delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'academia-materiais' AND academia.is_admin());
