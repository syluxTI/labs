ALTER TABLE academia.matriculas
  ADD COLUMN IF NOT EXISTS atalho_teste boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION academia.devolutiva_realizada(p_matricula uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM academia.meetings m
     WHERE m.matricula_id = p_matricula
       AND m.kind = 'devolutiva'
       AND m.status <> 'cancelled'
       AND (
         m.status = 'completed'
         OR (m.session_date + m.end_time) < (now() AT TIME ZONE 'America/Sao_Paulo')
       )
  );
$$;

CREATE OR REPLACE FUNCTION academia.atalho_teste_preencher_diagnostico()
 RETURNS TABLE(sessao uuid, score numeric, nivel text)
 LANGUAGE plpgsql
 VOLATILE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_sessao    uuid;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sem matrícula ativa na Academia';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM academia.matriculas m WHERE m.id = v_matricula AND m.atalho_teste) THEN
    RAISE EXCEPTION 'Atalho disponível apenas para contas de teste';
  END IF;

  SELECT s.id INTO v_sessao FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = v_matricula AND s.status = 'em_andamento';
  IF v_sessao IS NULL THEN
    v_sessao := academia.iniciar_diagnostico();
    IF NOT EXISTS (SELECT 1 FROM academia.diagnostico_sessoes s WHERE s.id = v_sessao AND s.status = 'em_andamento') THEN
      RAISE EXCEPTION 'Diagnóstico já concluído';
    END IF;
  END IF;

  INSERT INTO academia.diagnostico_respostas (sessao_id, pergunta_id, value, raw_score)
  SELECT v_sessao, x.id, to_jsonb(x.nota), x.nota
    FROM (
      SELECT q.id,
             CASE
               WHEN academia.area_do_titulo(b.title) = 'financeiro'
                 THEN 1 + (row_number() OVER (PARTITION BY b.id ORDER BY q.order_index) % 2)
               ELSE 4 + (row_number() OVER (PARTITION BY b.id ORDER BY q.order_index) % 2)
             END::numeric AS nota
        FROM academia.diagnostico_perguntas q
        JOIN academia.diagnostico_blocos b ON b.id = q.bloco_id
       WHERE q.is_active AND b.is_published
    ) x
  ON CONFLICT (sessao_id, pergunta_id)
  DO UPDATE SET value = EXCLUDED.value, raw_score = EXCLUDED.raw_score, answered_at = now();

  RETURN QUERY SELECT * FROM academia.concluir_diagnostico();
END;
$$;

GRANT EXECUTE ON FUNCTION academia.atalho_teste_preencher_diagnostico() TO authenticated;

CREATE OR REPLACE FUNCTION academia.atalho_teste_relatorio(p_sessao uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_empresa text;
  v_aluno   text;
  v_pilares jsonb;
  v_pior    record;
  v_media   numeric;
  v_nivel   text;
  v_meses   text[] := ARRAY['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
BEGIN
  SELECT coalesce(c.name, 'Empresa'), coalesce(p.full_name, 'Aluno')
    INTO v_empresa, v_aluno
    FROM academia.diagnostico_sessoes s
    JOIN academia.matriculas m ON m.id = s.matricula_id
    LEFT JOIN shared.companies c ON c.id = m.company_id
    LEFT JOIN shared.profiles p ON p.id = m.user_id
   WHERE s.id = p_sessao;

  SELECT jsonb_agg(jsonb_build_object(
           'nome', b.title,
           'nota', round(sc.raw_score, 1),
           'nivel', CASE WHEN sc.raw_score < 2 THEN 'critico' WHEN sc.raw_score < 3 THEN 'fragil' WHEN sc.raw_score < 4 THEN 'em_desenvolvimento' ELSE 'estruturado' END,
           'leitura', CASE
             WHEN sc.raw_score < 3 THEN format('A nota em %s mostra que esta área ainda funciona no improviso e precisa de atenção imediata.', b.title)
             ELSE format('A nota em %s indica uma área estruturada, que sustenta o crescimento da empresa.', b.title)
           END
         ) ORDER BY sc.raw_score ASC, b.order_index ASC),
         round(avg(sc.raw_score), 1)
    INTO v_pilares, v_media
    FROM academia.diagnostico_bloco_scores sc
    JOIN academia.diagnostico_blocos b ON b.id = sc.bloco_id
   WHERE sc.sessao_id = p_sessao AND sc.raw_score IS NOT NULL;

  SELECT b.title, sc.raw_score INTO v_pior
    FROM academia.diagnostico_bloco_scores sc
    JOIN academia.diagnostico_blocos b ON b.id = sc.bloco_id
   WHERE sc.sessao_id = p_sessao AND sc.raw_score IS NOT NULL
   ORDER BY sc.raw_score ASC, b.order_index ASC
   LIMIT 1;

  v_media := coalesce(v_media, 3);
  v_nivel := CASE WHEN v_media < 2 THEN 'critico' WHEN v_media < 3 THEN 'fragil' WHEN v_media < 4 THEN 'em_desenvolvimento' ELSE 'estruturado' END;

  RETURN jsonb_build_object(
    'capa', jsonb_build_object(
      'empresa', v_empresa,
      'aluno', v_aluno,
      'data', format('%s de %s de %s', extract(day from now())::int, v_meses[extract(month from now())::int], extract(year from now())::int),
      'nota_geral', v_media,
      'nivel_geral', v_nivel
    ),
    'resumo_executivo', jsonb_build_object(
      'titulo', format('Onde a %s está hoje', v_empresa),
      'texto', format('%s, o diagnóstico da %s mostra uma empresa com boa base na maior parte dos pilares, mas com uma fragilidade clara em %s. Enquanto essa área não ganhar estrutura, o resultado dos demais pilares não chega ao caixa na proporção que poderia.', v_aluno, v_empresa, coalesce(v_pior.title, 'um dos pilares')),
      'pontos_chave', jsonb_build_array(
        format('%s é o pilar mais frágil e o maior risco da operação hoje.', coalesce(v_pior.title, 'Um dos pilares')),
        'Os demais pilares estão estruturados e são o alicerce para crescer.',
        'A trilha da Academia começa exatamente pelo pilar mais frágil.'
      )
    ),
    'ranking_pilares', jsonb_build_object(
      'titulo', 'Ranking dos pilares',
      'pilares', coalesce(v_pilares, '[]'::jsonb),
      'insight', format('A fragilidade em %s compromete o aproveitamento das áreas que já estão estruturadas.', coalesce(v_pior.title, 'um dos pilares'))
    ),
    'pontos_criticos', jsonb_build_object(
      'titulo', 'O que trava a empresa hoje',
      'pontos', jsonb_build_array(jsonb_build_object(
        'titulo', format('%s sem rotina definida', coalesce(v_pior.title, 'Pilar')),
        'descricao', format('A área de %s ainda depende de decisões no improviso, o que gera retrabalho e perda de resultado.', coalesce(v_pior.title, 'pilar')),
        'recomendacao', format('Defina nesta semana um indicador simples para %s e acompanhe por quatro semanas.', coalesce(v_pior.title, 'o pilar')),
        'pilar', coalesce(v_pior.title, 'Geral')
      ))
    ),
    'proximos_passos', jsonb_build_object(
      'titulo', 'Por onde começar nas próximas semanas',
      'texto', format('A devolutiva com o consultor aprofunda esses pontos e conecta tudo ao início da sua trilha na Academia, começando por %s.', coalesce(v_pior.title, 'o pilar mais frágil')),
      'passos', jsonb_build_array(
        format('Esta semana: escolha um indicador de %s e registre o valor atual.', coalesce(v_pior.title, 'pilar')),
        'Nos próximos sete dias: assista às primeiras aulas da trilha.',
        'Nas próximas duas semanas: aplique a primeira mudança sugerida e meça o resultado.'
      )
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION academia.atalho_teste_apos_marcar_devolutiva()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_sessao uuid;
BEGIN
  IF NEW.kind <> 'devolutiva' THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM academia.matriculas m WHERE m.id = NEW.matricula_id AND m.atalho_teste) THEN
    RETURN NEW;
  END IF;

  UPDATE academia.meetings SET status = 'completed' WHERE id = NEW.id;

  SELECT s.id INTO v_sessao
    FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = NEW.matricula_id AND s.status = 'concluido'
   ORDER BY s.completed_at DESC NULLS LAST
   LIMIT 1;

  IF v_sessao IS NOT NULL THEN
    UPDATE academia.diagnostico_sessoes s
       SET relatorio = coalesce(s.relatorio, academia.atalho_teste_relatorio(v_sessao)),
           relatorio_original = coalesce(s.relatorio_original, academia.atalho_teste_relatorio(v_sessao)),
           relatorio_status = 'approved',
           relatorio_generated_at = coalesce(s.relatorio_generated_at, now()),
           relatorio_approved_at = now()
     WHERE s.id = v_sessao;
  END IF;

  PERFORM academia.abrir_trilha_se_puder(NEW.matricula_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tg_academia_atalho_teste_devolutiva ON academia.meetings;
CREATE TRIGGER tg_academia_atalho_teste_devolutiva
  AFTER INSERT ON academia.meetings
  FOR EACH ROW EXECUTE FUNCTION academia.atalho_teste_apos_marcar_devolutiva();
