-- Academia do Gestor — o CS passa a enxergar a trajetória do aluno.
--
-- O escopo do produto diz que "o CS tem que conseguir acompanhar esse cliente",
-- e que provas, exercícios e demais interações têm que ficar gravados. A parte
-- de gravar já existe desde o Bloco 1 (`academia.atividade_log` e as tabelas de
-- progresso). O que faltava era alguém poder LER: todas as policies de leitura
-- da trajetória são `matricula_id = my_matricula_id() OR is_admin()`, ou seja,
-- ou é o próprio aluno, ou é admin. O CS não via nada.
SET check_function_bodies = false;

-- ===========================================================================
-- 1. Quem é "staff" aqui
-- ===========================================================================

-- `academia.has_access()` já deixa staff interno ENTRAR no produto (é uma das
-- três condições dela), então quem é staff hoje já navega a trilha como um
-- aluno navegaria. Esta função estende o mesmo grupo à leitura do progresso
-- alheio — não é uma fronteira de confiança nova, é a mesma.
--
-- `is_admin()` entra explicitamente no OR porque um admin pode existir só na
-- tabela legada `public.user_roles`, sem linha em `user_roles_v2` — e
-- `is_internal_staff` olha apenas a v2.
--
-- LIMITE CONHECIDO: isto é staff GLOBAL, não "o CS daquele aluno". A Academia
-- ainda não tem vínculo CS↔matrícula (a carteira depende de mover `core.cs_pool`
-- para `shared`, ver a decisão pendente). Quando esse vínculo existir, o certo é
-- apertar as policies de leitura para o CS responsável, como o CORE faz com
-- `is_engagement_leader`.
CREATE OR REPLACE FUNCTION academia.is_staff()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT academia.is_admin() OR public.is_internal_staff(auth.uid());
$$;

GRANT EXECUTE ON FUNCTION academia.is_staff() TO anon, authenticated, service_role;

COMMENT ON FUNCTION academia.is_staff() IS
  'Staff interno (inclui CS) para LEITURA da trajetória do aluno. Escrita continua só com is_admin(). Global por enquanto: não existe vínculo CS↔matrícula na Academia.';

-- ===========================================================================
-- 2. Leitura da trajetória
-- ===========================================================================
--
-- Só o SELECT muda. Nenhuma policy de escrita passa a aceitar `is_staff()`:
-- corrigir prova à mão, mexer em progresso ou trocar a etapa continuam sendo
-- ações de admin. O CS acompanha; não edita.

DROP POLICY IF EXISTS academia_log_read ON academia.atividade_log;
CREATE POLICY academia_log_read ON academia.atividade_log
  FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_staff());

DROP POLICY IF EXISTS academia_completions_read ON academia.aula_completions;
CREATE POLICY academia_completions_read ON academia.aula_completions
  FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_staff());

DROP POLICY IF EXISTS academia_video_progress_read ON academia.aula_video_progress;
CREATE POLICY academia_video_progress_read ON academia.aula_video_progress
  FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_staff());

DROP POLICY IF EXISTS academia_bv_progresso_read ON academia.boas_vindas_progresso;
CREATE POLICY academia_bv_progresso_read ON academia.boas_vindas_progresso
  FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_staff());

DROP POLICY IF EXISTS academia_tentativas_read ON academia.tentativas;
CREATE POLICY academia_tentativas_read ON academia.tentativas
  FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_staff());

DROP POLICY IF EXISTS academia_diag_sessao_read ON academia.diagnostico_sessoes;
CREATE POLICY academia_diag_sessao_read ON academia.diagnostico_sessoes
  FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_staff());

DROP POLICY IF EXISTS academia_diag_score_read ON academia.diagnostico_bloco_scores;
CREATE POLICY academia_diag_score_read ON academia.diagnostico_bloco_scores
  FOR SELECT TO authenticated
  USING (
    academia.is_staff()
    OR EXISTS (
      SELECT 1 FROM academia.diagnostico_sessoes s
       WHERE s.id = diagnostico_bloco_scores.sessao_id
         AND s.matricula_id = academia.my_matricula_id()
    )
  );

DROP POLICY IF EXISTS academia_diag_resposta_read ON academia.diagnostico_respostas;
CREATE POLICY academia_diag_resposta_read ON academia.diagnostico_respostas
  FOR SELECT TO authenticated
  USING (
    academia.is_staff()
    OR EXISTS (
      SELECT 1 FROM academia.diagnostico_sessoes s
       WHERE s.id = diagnostico_respostas.sessao_id
         AND s.matricula_id = academia.my_matricula_id()
    )
  );

DROP POLICY IF EXISTS academia_respostas_read ON academia.respostas;
CREATE POLICY academia_respostas_read ON academia.respostas
  FOR SELECT TO authenticated
  USING (
    academia.is_staff()
    OR EXISTS (
      SELECT 1 FROM academia.tentativas t
       WHERE t.id = respostas.tentativa_id
         AND t.matricula_id = academia.my_matricula_id()
    )
  );

-- `matriculas` tinha uma terceira condição, e ela FICA: sócios da mesma empresa
-- se enxergam. Só acrescentamos o staff.
DROP POLICY IF EXISTS academia_matriculas_read ON academia.matriculas;
CREATE POLICY academia_matriculas_read ON academia.matriculas
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR academia.is_staff()
    OR EXISTS (
      SELECT 1 FROM shared.users_companies uc
       WHERE uc.company_id = matriculas.company_id AND uc.user_id = auth.uid()
    )
  );

-- ===========================================================================
-- 3. A lista de alunos
-- ===========================================================================

-- Uma chamada em vez de N+1 no cliente. Sem esta RPC, montar a lista seria
-- puxar matrículas, depois perfis, depois empresas, depois contar aulas
-- concluídas por aluno — quatro idas para uma tela.
--
-- `total_aulas` é o mesmo denominador que o aluno vê (aula publicada e não
-- arquivada), para o percentual daqui bater com o da tela dele.
CREATE OR REPLACE FUNCTION academia.staff_listar_alunos()
 RETURNS TABLE (
   matricula_id     uuid,
   user_id          uuid,
   company_id       uuid,
   nome             text,
   email            text,
   empresa          text,
   status           text,
   etapa            text,
   aulas_concluidas integer,
   total_aulas      integer,
   diagnostico_score numeric,
   ultima_atividade timestamptz,
   started_at       timestamptz
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas staff pode listar alunos';
  END IF;

  RETURN QUERY
  WITH total AS (
    SELECT count(*)::integer AS n
      FROM academia.aulas a
      JOIN academia.modulos m ON m.id = a.modulo_id
     WHERE a.is_published AND a.deleted_at IS NULL
       AND m.is_published AND m.deleted_at IS NULL
  )
  SELECT m.id,
         m.user_id,
         m.company_id,
         p.full_name,
         p.email,
         c.name,
         m.status::text,
         m.etapa::text,
         (SELECT count(*)::integer FROM academia.aula_completions ac WHERE ac.matricula_id = m.id),
         (SELECT n FROM total),
         (SELECT s.overall_score FROM academia.diagnostico_sessoes s
           WHERE s.matricula_id = m.id AND s.status = 'concluido'
           ORDER BY s.completed_at DESC NULLS LAST LIMIT 1),
         (SELECT max(l.occurred_at) FROM academia.atividade_log l WHERE l.matricula_id = m.id),
         m.started_at
    FROM academia.matriculas m
    LEFT JOIN shared.profiles p ON p.id = m.user_id
    LEFT JOIN shared.companies c ON c.id = m.company_id
   ORDER BY (SELECT max(l.occurred_at) FROM academia.atividade_log l WHERE l.matricula_id = m.id)
              DESC NULLS LAST;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_listar_alunos() TO authenticated, service_role;
