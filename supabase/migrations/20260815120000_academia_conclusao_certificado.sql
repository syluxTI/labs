-- Academia do Gestor — reunião de conclusão e certificado (RF07, RN07, RF16).
--
-- A RN07 diz que a reunião de conclusão só acontece depois da aprovação nos 5
-- módulos, e a etapa 10 do briefing entrega o certificado depois dela. Nada
-- disso existia: `academia.matriculas.completed_at` estava lá desde o começo e
-- NINGUÉM nunca escreveu nele — não havia regra dizendo o que é "concluir".
--
-- A regra que você escolheu: aprovado em todas as provas de módulo publicadas
-- E a reunião de conclusão realizada. As duas coisas, nessa ordem.

-- ============================================================================
-- 1) A reunião de conclusão passa a existir
-- ============================================================================

-- O CHECK de `kind` cresce, como o comentário na migração do agendamento já
-- antecipava.
ALTER TABLE academia.meetings DROP CONSTRAINT IF EXISTS meetings_kind_check;
ALTER TABLE academia.meetings DROP CONSTRAINT IF EXISTS academia_meetings_kind_check;
DO $$
BEGIN
  ALTER TABLE academia.meetings
    ADD CONSTRAINT academia_meetings_kind_check
    CHECK (kind IN ('devolutiva', 'conclusao'));
EXCEPTION WHEN duplicate_object THEN NULL;
END;
$$;

-- O índice de "uma ativa por matrícula" era por (matricula_id, kind) e continua
-- valendo: uma devolutiva ativa E uma conclusão ativa podem coexistir, que é o
-- desejado.

-- ============================================================================
-- 2) Quando a conclusão libera
-- ============================================================================

-- RN07: só depois de aprovado em TODAS as provas de módulo publicadas.
--
-- "Todas as publicadas", e não "cinco": o briefing fala em 5 módulos, mas
-- amarrar o número no banco quebraria no dia em que o programa tivesse 4 ou 6.
-- Quem define quantos são é o conteúdo publicado.
--
-- Devolve false também quando não há prova nenhuma publicada — liberar a
-- conclusão de um programa sem provas seria liberar para todo mundo no primeiro
-- dia.
CREATE OR REPLACE FUNCTION academia.pode_agendar_conclusao()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_total int;
  v_aprovadas int;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN RETURN false; END IF;

  SELECT count(*) INTO v_total
    FROM academia.avaliacoes a
   WHERE a.scope = 'modulo' AND a.kind = 'prova' AND a.is_published;

  IF v_total = 0 THEN RETURN false; END IF;

  SELECT count(DISTINCT t.avaliacao_id) INTO v_aprovadas
    FROM academia.tentativas t
    JOIN academia.avaliacoes a ON a.id = t.avaliacao_id
   WHERE t.matricula_id = v_matricula
     AND a.scope = 'modulo' AND a.kind = 'prova' AND a.is_published
     AND t.passed = true;

  RETURN v_aprovadas >= v_total;
END;
$$;

-- Quanto falta, para a tela dizer algo melhor que "bloqueado".
CREATE OR REPLACE FUNCTION academia.progresso_para_conclusao()
 RETURNS TABLE(aprovadas bigint, total bigint, liberado boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT
    (SELECT count(DISTINCT t.avaliacao_id)
       FROM academia.tentativas t
       JOIN academia.avaliacoes a ON a.id = t.avaliacao_id
      WHERE t.matricula_id = academia.my_matricula_id()
        AND a.scope = 'modulo' AND a.kind = 'prova' AND a.is_published
        AND t.passed = true),
    (SELECT count(*) FROM academia.avaliacoes a
      WHERE a.scope = 'modulo' AND a.kind = 'prova' AND a.is_published),
    academia.pode_agendar_conclusao();
$$;

GRANT EXECUTE ON FUNCTION academia.pode_agendar_conclusao() TO authenticated;
GRANT EXECUTE ON FUNCTION academia.progresso_para_conclusao() TO authenticated;

-- ============================================================================
-- 3) Concluir o programa
-- ============================================================================

-- Quem fecha é o consultor, depois da reunião. Automático pela transcrição
-- seria tentador, mas concluir o programa é ato de gente: o consultor pode ter
-- combinado que falta algo.
--
-- Revalida a RN07 no servidor em vez de confiar no gate da tela — o cliente é
-- parte hostil, e conclusão emite certificado.
CREATE OR REPLACE FUNCTION academia.registrar_conclusao(p_meeting_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_total int;
  v_aprovadas int;
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode concluir o programa de um aluno';
  END IF;

  SELECT matricula_id INTO v_matricula
    FROM academia.meetings WHERE id = p_meeting_id AND kind = 'conclusao';
  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Reunião de conclusão não encontrada';
  END IF;

  SELECT count(*) INTO v_total
    FROM academia.avaliacoes a
   WHERE a.scope = 'modulo' AND a.kind = 'prova' AND a.is_published;

  SELECT count(DISTINCT t.avaliacao_id) INTO v_aprovadas
    FROM academia.tentativas t
    JOIN academia.avaliacoes a ON a.id = t.avaliacao_id
   WHERE t.matricula_id = v_matricula
     AND a.scope = 'modulo' AND a.kind = 'prova' AND a.is_published
     AND t.passed = true;

  IF v_total = 0 OR v_aprovadas < v_total THEN
    RAISE EXCEPTION 'O aluno ainda não foi aprovado em todos os módulos (% de %)',
      v_aprovadas, v_total;
  END IF;

  UPDATE academia.meetings SET status = 'completed' WHERE id = p_meeting_id;

  UPDATE academia.matriculas
     SET completed_at = COALESCE(completed_at, now()),
         etapa = 'concluida',
         progresso_pct = 100
   WHERE id = v_matricula;

  PERFORM academia.log_evento(v_matricula, 'programa_concluido', 'meetings', p_meeting_id, '{}'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION academia.registrar_conclusao(uuid) TO authenticated;

-- ============================================================================
-- 4) O certificado
-- ============================================================================

-- Os dados do certificado, para o aluno que concluiu.
--
-- Devolve zero linhas para quem não concluiu: o gate é do servidor, não do
-- botão. Sem isso, bastaria abrir a rota do PDF para emitir um certificado que
-- ninguém ganhou.
CREATE OR REPLACE FUNCTION academia.meu_certificado()
 RETURNS TABLE(
   aluno_nome text, empresa text, concluido_em timestamptz,
   modulos_aprovados bigint, codigo text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
  SELECT
    COALESCE(p.full_name, p.email, 'Aluno'),
    c.name,
    m.completed_at,
    (SELECT count(DISTINCT t.avaliacao_id)
       FROM academia.tentativas t
       JOIN academia.avaliacoes a ON a.id = t.avaliacao_id
      WHERE t.matricula_id = m.id AND a.scope = 'modulo' AND t.passed = true),
    -- Código curto e estável, derivado do id da matrícula. Serve para conferir
    -- um certificado impresso contra a plataforma; não é assinatura digital.
    upper(substr(replace(m.id::text, '-', ''), 1, 8))
  FROM academia.matriculas m
  LEFT JOIN public.profiles p ON p.id = m.user_id
  LEFT JOIN shared.companies c ON c.id = m.company_id
 WHERE m.id = academia.my_matricula_id()
   AND m.completed_at IS NOT NULL;
$$;

GRANT EXECUTE ON FUNCTION academia.meu_certificado() TO authenticated;
