-- Academia do Gestor — comprovação de aplicação prática (RF09, RF10b, RN04).
--
-- A RN04 diz que aprovar num módulo exige DUAS coisas: 60% no conhecimento
-- técnico e a aplicação prática comprovada, validada pelo CS/Consultoria. A
-- primeira já funciona; a segunda não tinha como o aluno enviar nada.
--
-- POR QUE ISTO É QUASE SÓ CONFIGURAÇÃO
--
-- O contrato já estava escrito no banco desde o Bloco 1 do produto. O COMMENT
-- de `academia.questoes.config` (20260812140002) já previa
-- `upload: {bucket, accept, max_files}`, e a regra geral do motor é
-- "`config.answer` presente ⇒ auto-corrigível; ausente ⇒ correção humana".
-- Uma questão de upload não tem gabarito, então `academia._corrigir` já
-- devolve NULL para ela, `submit_tentativa` já deixa a tentativa em
-- `submetida`, e `grade_resposta` já dá nota com feedback, promove a tentativa
-- e carimba quem corrigiu e quando.
--
-- Falta o bucket, o gate de quem corrige, e a fila de trabalho.

-- ============================================================================
-- 1) Quem pode corrigir
-- ============================================================================

-- MUDANÇA DELIBERADA DE UMA DECISÃO ANTERIOR.
--
-- `20260812200000_academia_acompanhamento_staff.sql:29` registrou que "o CS
-- acompanha; não edita" — corrigir prova era ação de admin. O briefing atribui
-- a validação da aplicação prática ao CS/Consultoria, e a conta fecha contra a
-- regra antiga: 25 alunos × 5 módulos = 125 comprovações caindo numa pessoa só.
--
-- Fica registrado aqui para quem ler depois não achar que foi descuido. O que
-- NÃO muda: continua sendo staff interno (`academia.is_staff()` = admin ou
-- equipe BRL), nunca o próprio aluno.
CREATE OR REPLACE FUNCTION academia.grade_resposta(
  p_resposta_id uuid,
  p_points      numeric,
  p_feedback    text DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_tentativa uuid; v_max numeric; v_obtido numeric; v_pendentes int;
  v_av record; v_pct numeric; v_matricula uuid; v_questao_points numeric;
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode corrigir respostas';
  END IF;

  SELECT r.tentativa_id, q.points INTO v_tentativa, v_questao_points
    FROM academia.respostas r
    JOIN academia.questoes q ON q.id = r.questao_id
   WHERE r.id = p_resposta_id;
  IF v_tentativa IS NULL THEN RAISE EXCEPTION 'Resposta não encontrada'; END IF;

  IF p_points < 0 OR p_points > v_questao_points THEN
    RAISE EXCEPTION 'Nota fora do intervalo (0 a %)', v_questao_points;
  END IF;

  -- Daqui para baixo é o corpo original, sem alteração: só o gate acima muda.
  -- Recolar a função inteira é o custo de o Postgres não permitir trocar só a
  -- primeira linha — mesma coisa que 20260707150000 fez com
  -- compute_host_availability.
  UPDATE academia.respostas
     SET points_awarded = p_points,
         is_correct = (p_points >= v_questao_points),
         feedback = COALESCE(p_feedback, feedback)
   WHERE id = p_resposta_id;

  SELECT count(*) INTO v_pendentes
    FROM academia.respostas r WHERE r.tentativa_id = v_tentativa AND r.is_correct IS NULL;
  IF v_pendentes > 0 THEN RETURN; END IF;

  SELECT t.matricula_id INTO v_matricula FROM academia.tentativas t WHERE t.id = v_tentativa;
  SELECT a.* INTO v_av FROM academia.avaliacoes a
    JOIN academia.tentativas t ON t.avaliacao_id = a.id WHERE t.id = v_tentativa;

  SELECT COALESCE(sum(q.points), 0) INTO v_max
    FROM academia.questoes q WHERE q.avaliacao_id = v_av.id AND q.is_active;
  SELECT COALESCE(sum(r.points_awarded), 0) INTO v_obtido
    FROM academia.respostas r WHERE r.tentativa_id = v_tentativa;

  v_pct := CASE WHEN v_max > 0 THEN round(v_obtido / v_max * 100, 2) ELSE NULL END;

  UPDATE academia.tentativas
     SET status = 'corrigida', graded_at = now(), graded_by = auth.uid(),
         score = v_pct, max_score = v_max,
         passed = CASE WHEN v_av.passing_score IS NULL THEN true
                       ELSE COALESCE(v_pct, 0) >= v_av.passing_score END
   WHERE id = v_tentativa;

  PERFORM academia.log_evento(v_matricula, 'tentativa_corrigida', 'tentativas', v_tentativa,
                              jsonb_build_object('score', v_pct));
END;
$$;

GRANT EXECUTE ON FUNCTION academia.grade_resposta(uuid, numeric, text) TO authenticated;

-- ============================================================================
-- 2) A fila de correção
-- ============================================================================

-- Tentativas aguardando mão humana, mais velhas primeiro.
--
-- Sem esta lista o trabalho é invisível: o aluno envia a comprovação, a
-- tentativa fica `submetida`, e ninguém fica sabendo. Foi o que aconteceu com
-- o `useGradeResposta`, que existia sem nenhuma tela chamando.
CREATE OR REPLACE FUNCTION academia.staff_fila_correcao()
 RETURNS TABLE(
   tentativa_id uuid, matricula_id uuid, aluno_nome text, empresa text,
   avaliacao_titulo text, modulo_titulo text,
   submetida_em timestamptz, respostas_pendentes bigint
 )
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode ver a fila de correção';
  END IF;

  RETURN QUERY
  SELECT t.id, t.matricula_id, p.full_name, c.name,
         a.title, m.title,
         t.submitted_at,
         count(*) FILTER (WHERE r.is_correct IS NULL)
    FROM academia.tentativas t
    JOIN academia.avaliacoes a ON a.id = t.avaliacao_id
    JOIN academia.respostas r  ON r.tentativa_id = t.id
    JOIN academia.matriculas mt ON mt.id = t.matricula_id
    LEFT JOIN public.profiles p ON p.id = mt.user_id
    LEFT JOIN shared.companies c ON c.id = mt.company_id
    LEFT JOIN academia.modulos m ON m.id = a.modulo_id
   WHERE t.status = 'submetida'
   GROUP BY t.id, t.matricula_id, p.full_name, c.name, a.title, m.title, t.submitted_at
  HAVING count(*) FILTER (WHERE r.is_correct IS NULL) > 0
   ORDER BY t.submitted_at ASC;
END;
$$;

-- As respostas de uma tentativa, com a questão ao lado, para a tela de
-- correção mostrar pergunta e resposta juntas.
CREATE OR REPLACE FUNCTION academia.staff_respostas_da_tentativa(p_tentativa_id uuid)
 RETURNS TABLE(
   resposta_id uuid, questao_id uuid, enunciado text, input_type text,
   config jsonb, points numeric, value jsonb,
   is_correct boolean, points_awarded numeric, feedback text
 )
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode ver respostas de aluno';
  END IF;

  RETURN QUERY
  SELECT r.id, q.id, q.text, q.input_type, q.config, q.points, r.value,
         r.is_correct, r.points_awarded, r.feedback
    FROM academia.respostas r
    JOIN academia.questoes q ON q.id = r.questao_id
   WHERE r.tentativa_id = p_tentativa_id
   ORDER BY q.order_index;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_fila_correcao() TO authenticated;
GRANT EXECUTE ON FUNCTION academia.staff_respostas_da_tentativa(uuid) TO authenticated;

-- ============================================================================
-- 3) Bucket das comprovações
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('academia-comprovacoes', 'academia-comprovacoes', false, 52428800, NULL)
ON CONFLICT (id) DO NOTHING;

-- Bucket PRÓPRIO, e não `academia-materiais`.
--
-- A policy de leitura daquele bucket faz EXISTS contra `academia.materiais` —
-- um arquivo de comprovação não teria linha lá e ninguém o leria, nem o dono.
-- E misturar material didático com prova de aluno num bucket só faria a mesma
-- policy responder a duas perguntas diferentes.
--
-- A leitura espelha a RLS: o aluno lê o que ele mesmo enviou (a primeira pasta
-- do caminho é a matrícula dele), a equipe lê tudo para corrigir. É a lição do
-- vazamento do gabarito — esconder a linha não esconde o arquivo, e a listagem
-- do bucket é um SELECT em storage.objects.
CREATE POLICY "Academia comprovações: leitura" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'academia-comprovacoes'
    AND (
      academia.is_staff()
      OR (storage.foldername(name))[1] = academia.my_matricula_id()::text
    )
  );

CREATE POLICY "Academia comprovações: envio" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'academia-comprovacoes'
    AND (storage.foldername(name))[1] = academia.my_matricula_id()::text
  );

-- Apagar só o próprio, e só antes de a equipe corrigir seria o ideal; como o
-- Storage não enxerga o estado da tentativa, a garantia real é que a resposta
-- já corrigida não é mais editável pelo aluno (RLS de `respostas`).
CREATE POLICY "Academia comprovações: remoção" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'academia-comprovacoes'
    AND (
      academia.is_staff()
      OR (storage.foldername(name))[1] = academia.my_matricula_id()::text
    )
  );

-- ============================================================================
-- 4) RF04 — registro de acesso ao material
-- ============================================================================

-- O briefing pede materiais "com registro de acesso". Guardar o download na
-- mesma linha do tempo que já mostra vídeo assistido e prova feita — em vez de
-- tabela nova — mantém a leitura do CS num lugar só.
CREATE OR REPLACE FUNCTION academia.registrar_acesso_material(p_material_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_titulo text;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN RETURN; END IF;

  SELECT title INTO v_titulo FROM academia.materiais WHERE id = p_material_id;
  IF v_titulo IS NULL THEN RETURN; END IF;

  PERFORM academia.log_evento(
    v_matricula, 'material_acessado', 'materiais', p_material_id,
    jsonb_build_object('titulo', v_titulo)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION academia.registrar_acesso_material(uuid) TO authenticated;
