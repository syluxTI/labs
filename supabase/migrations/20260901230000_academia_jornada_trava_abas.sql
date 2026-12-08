-- Academia — a jornada passa a travar e destravar as abas.
--
-- O aluno entra e só tem Boas-vindas. Assistir os vídeos abre o Diagnóstico;
-- responder o diagnóstico abre Reuniões; o relatório aprovado — que já exige a
-- devolutiva ter acontecido — abre a Trilha e o Fale com a equipe.
--
-- ─────────────────────────────────────────────────────────────────────────────
-- POR QUE O PORTÃO DA TRILHA É UM CARIMBO, E NÃO UM CÁLCULO
--
-- O desenho óbvio é derivar tudo na hora: «relatório aprovado E devolutiva já
-- ocorrida». Ele tem um defeito que só aparece em produção.
--
-- `salvar_relatorio_diagnostico` grava `relatorio_status = 'draft'` a CADA
-- edição — de propósito, para o aluno não ver o texto mudar por baixo. Com um
-- portão derivado, alguém do time corrigindo uma vírgula num relatório já
-- aprovado FECHARIA A TRILHA embaixo de um aluno que está estudando. No meio da
-- sessão, sem aviso, sem log, e sem ninguém entender o que houve.
--
-- Por isso `trilha_aberta_em` é um carimbo MONOTÔNICO: uma vez aberta, a trilha
-- não fecha. E, de quebra, ele resolve os alunos antigos com um backfill de uma
-- linha, em vez de uma cláusula «OU já estava na trilha» que ficaria no código
-- para sempre sem ninguém saber quando poderia sair.
--
-- Quem carimba é `abrir_trilha_se_puder()`, idempotente, chamada de dois
-- lugares porque os dois eventos não têm ordem garantida:
--   • ao aprovar o relatório  → cobre "a reunião já tinha passado";
--   • ao ler a jornada        → cobre "aprovou antes, a reunião passou depois",
--                               que é o caso COMUM (o relatório é preparado
--                               justamente para o professor apresentar).
-- O segundo evento é a passagem do tempo, e tempo não tem ator que escreva.
-- ─────────────────────────────────────────────────────────────────────────────

-- ---------------------------------------------------------------------------
-- 1. O carimbo
-- ---------------------------------------------------------------------------

ALTER TABLE academia.matriculas
  ADD COLUMN IF NOT EXISTS trilha_aberta_em timestamptz;

COMMENT ON COLUMN academia.matriculas.trilha_aberta_em IS
  'Quando a trilha foi liberada. Monotônico: uma vez preenchido, não volta a '
  'NULL — acesso concedido não se retira porque a equipe reabriu o relatório.';

-- Os alunos que já estavam na trilha antes desta regra existir. Sem isto, a
-- regra nova expulsaria de um dia para o outro quem já estava estudando.
UPDATE academia.matriculas
   SET trilha_aberta_em = COALESCE(started_at, created_at, now())
 WHERE trilha_aberta_em IS NULL
   AND etapa IN ('trilha', 'concluida');

-- ---------------------------------------------------------------------------
-- 2. O predicado da devolutiva, num lugar só
--
-- Ele já existia dentro de `meu_relatorio_diagnostico()`, com o fuso e o
-- cancelamento corretos, e estava reescrito três vezes em TypeScript com o
-- relógio do BROWSER. Extrair é melhor do que copiar: uma segunda cópia em SQL
-- seria pior que as de TS, porque ninguém dá grep em SQL.
-- ---------------------------------------------------------------------------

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
       -- Cancelada não conta: a conversa não aconteceu, mesmo que a data
       -- marcada já tenha passado.
       AND m.status <> 'cancelled'
       AND (m.session_date + m.end_time) < (now() AT TIME ZONE 'America/Sao_Paulo')
  );
$$;

GRANT EXECUTE ON FUNCTION academia.devolutiva_realizada(uuid) TO authenticated, service_role;

-- E a função que já tinha a regra passa a chamar o helper. Mesmo resultado,
-- uma cópia a menos.
CREATE OR REPLACE FUNCTION academia.meu_relatorio_diagnostico()
 RETURNS TABLE(sessao_id uuid, relatorio jsonb, aprovada_em timestamptz, overall_score numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT s.id, s.relatorio, s.relatorio_approved_at, s.overall_score
    FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = academia.my_matricula_id()
     AND s.relatorio_status = 'approved'
     AND s.relatorio IS NOT NULL
     AND academia.devolutiva_realizada(s.matricula_id)
   ORDER BY s.completed_at DESC NULLS LAST
   LIMIT 1;
$$;

-- ---------------------------------------------------------------------------
-- 3. O carimbo, escrito de forma idempotente
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION academia.abrir_trilha_se_puder(p_matricula uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 VOLATILE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_abriu boolean := false;
BEGIN
  IF p_matricula IS NULL THEN
    RETURN false;
  END IF;

  UPDATE academia.matriculas m
     SET trilha_aberta_em = now()
   WHERE m.id = p_matricula
     AND m.trilha_aberta_em IS NULL
     AND academia.devolutiva_realizada(m.id)
     AND EXISTS (
       SELECT 1 FROM academia.diagnostico_sessoes s
        WHERE s.matricula_id = m.id
          AND s.relatorio_status = 'approved'
          AND s.relatorio IS NOT NULL
     );

  GET DIAGNOSTICS v_abriu = ROW_COUNT;

  IF v_abriu THEN
    PERFORM academia.log_evento(p_matricula, 'trilha_liberada', 'matriculas', p_matricula, '{}'::jsonb);
  END IF;

  RETURN v_abriu;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.abrir_trilha_se_puder(uuid) TO authenticated, service_role;

-- Escape hatch da equipe. Sem ele, destravar um aluno preso numa fila de
-- revisão esquecida exigiria SQL no dashboard — e é o tipo de coisa que
-- acontece justamente quando ninguém tem acesso ao dashboard.
CREATE OR REPLACE FUNCTION academia.staff_destravar_trilha(p_matricula uuid)
 RETURNS void
 LANGUAGE plpgsql
 VOLATILE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode destravar a trilha';
  END IF;

  UPDATE academia.matriculas
     SET trilha_aberta_em = COALESCE(trilha_aberta_em, now())
   WHERE id = p_matricula;

  PERFORM academia.log_evento(p_matricula, 'trilha_destravada_pela_equipe', 'matriculas', p_matricula, '{}'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_destravar_trilha(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. A etapa `devolutiva` deixa de ser letra morta
--
-- `concluir_diagnostico` pulava de 'diagnostico' direto para 'trilha', e o
-- próprio arquivo admitia num TODO: "parar em 'devolutiva' e só ir para
-- 'trilha' depois da reunião". A devolutiva existe desde então.
--
-- O CORPO ABAIXO É A DEFINIÇÃO VIGENTE, COPIADA DO BANCO, com uma linha
-- trocada. Não foi reescrita à mão de propósito: a função valida perguntas
-- obrigatórias, calcula nota por bloco numa escala 0–100 e devolve colunas com
-- nomes específicos. Reescrevê-la "do jeito que parece" quebraria o cálculo do
-- diagnóstico sem erro nenhum aparecer.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION academia.concluir_diagnostico()
 RETURNS TABLE(sessao uuid, score numeric, nivel text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $function$
DECLARE
  v_matricula uuid; v_sessao uuid; v_faltando int;
  v_media numeric; v_score numeric; v_nivel text;
BEGIN
  v_matricula := academia.my_matricula_id();
  SELECT s.id INTO v_sessao FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = v_matricula AND s.status = 'em_andamento';
  IF v_sessao IS NULL THEN
    RAISE EXCEPTION 'Nenhum diagnóstico em andamento';
  END IF;

  SELECT count(*) INTO v_faltando
    FROM academia.diagnostico_perguntas q
    JOIN academia.diagnostico_blocos b ON b.id = q.bloco_id
   WHERE q.is_active AND q.is_required AND b.is_published
     AND NOT EXISTS (
       SELECT 1 FROM academia.diagnostico_respostas r
        WHERE r.sessao_id = v_sessao AND r.pergunta_id = q.id
          AND r.value IS NOT NULL AND jsonb_typeof(r.value) <> 'null'
     );
  IF v_faltando > 0 THEN
    RAISE EXCEPTION 'Ainda faltam % pergunta(s) obrigatória(s)', v_faltando;
  END IF;

  -- Nota por bloco: média dos raw_score (escala 1–5) normalizada para 0–100.
  -- Perguntas sem raw_score (texto, lista...) não entram na conta.
  INSERT INTO academia.diagnostico_bloco_scores (sessao_id, bloco_id, raw_score, weighted_score, maturity_level)
  SELECT v_sessao, b.id,
         round(avg(r.raw_score), 2),
         round(((avg(r.raw_score) - 1) / 4) * 100, 2),
         CASE
           WHEN ((avg(r.raw_score) - 1) / 4) * 100 >= 80 THEN 'otimizado'
           WHEN ((avg(r.raw_score) - 1) / 4) * 100 >= 60 THEN 'gerenciado'
           WHEN ((avg(r.raw_score) - 1) / 4) * 100 >= 40 THEN 'definido'
           WHEN ((avg(r.raw_score) - 1) / 4) * 100 >= 20 THEN 'repetivel'
           ELSE 'inicial'
         END
    FROM academia.diagnostico_blocos b
    JOIN academia.diagnostico_perguntas q ON q.bloco_id = b.id AND q.is_active
    JOIN academia.diagnostico_respostas r ON r.pergunta_id = q.id AND r.sessao_id = v_sessao
   WHERE b.is_published AND r.raw_score IS NOT NULL
   GROUP BY b.id
  ON CONFLICT (sessao_id, bloco_id) DO UPDATE
     SET raw_score = EXCLUDED.raw_score,
         weighted_score = EXCLUDED.weighted_score,
         maturity_level = EXCLUDED.maturity_level,
         calculated_at = now();

  SELECT avg(r.raw_score) INTO v_media
    FROM academia.diagnostico_respostas r
   WHERE r.sessao_id = v_sessao AND r.raw_score IS NOT NULL;

  IF v_media IS NULL THEN
    v_score := NULL; v_nivel := NULL;
  ELSE
    v_score := round(((v_media - 1) / 4) * 100, 1);
    v_nivel := CASE
                 WHEN v_score >= 80 THEN 'otimizado'
                 WHEN v_score >= 60 THEN 'gerenciado'
                 WHEN v_score >= 40 THEN 'definido'
                 WHEN v_score >= 20 THEN 'repetivel'
                 ELSE 'inicial'
               END;
  END IF;

  UPDATE academia.diagnostico_sessoes
     SET status = 'concluido', completed_at = now(),
         overall_score = v_score, maturity_level = v_nivel
   WHERE id = v_sessao;

  -- A ÚNICA linha que muda nesta função: para em 'devolutiva' em vez de pular
  -- para 'trilha'. Era o TODO que o próprio arquivo original registrava —
  -- "parar em 'devolutiva' e só ir para 'trilha' depois da reunião" — escrito
  -- quando a devolutiva ainda não existia. Ela existe desde então.
  --
  -- Quem libera a trilha agora é `minha_jornada()`, calculando: relatório
  -- aprovado E devolutiva já ocorrida. Nada avança a etapa guardada para
  -- 'trilha', porque metade dessa condição é temporal e não tem evento.
  UPDATE academia.matriculas
     SET etapa = 'devolutiva'
   WHERE id = v_matricula AND etapa IN ('boas_vindas', 'diagnostico');

  PERFORM academia.log_evento(v_matricula, 'diagnostico_concluido', 'diagnostico_sessoes', v_sessao,
                              jsonb_build_object('score', v_score, 'nivel', v_nivel));

  RETURN QUERY SELECT v_sessao, v_score, v_nivel;
END;
$function$;

GRANT EXECUTE ON FUNCTION academia.concluir_diagnostico() TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Aprovar o relatório tenta abrir a trilha
--
-- Cobre a ordem "a reunião já tinha passado quando a equipe aprovou". A outra
-- ordem — a comum — é coberta na leitura da jornada.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION academia.aprovar_relatorio_diagnostico(
  p_sessao_id uuid,
  p_relatorio jsonb DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode aprovar o relatório';
  END IF;

  UPDATE academia.diagnostico_sessoes
     SET relatorio = COALESCE(p_relatorio, relatorio),
         relatorio_status = 'approved',
         relatorio_approved_at = now(),
         relatorio_approved_by = auth.uid()
   WHERE id = p_sessao_id
     AND COALESCE(p_relatorio, relatorio) IS NOT NULL
  RETURNING matricula_id INTO v_matricula;

  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sessão sem relatório para aprovar';
  END IF;

  PERFORM academia.log_evento(
    v_matricula, 'relatorio_aprovado', 'diagnostico_sessoes', p_sessao_id, '{}'::jsonb
  );

  -- A única linha nova nesta função.
  PERFORM academia.abrir_trilha_se_puder(v_matricula);
END;
$$;

GRANT EXECUTE ON FUNCTION academia.aprovar_relatorio_diagnostico(uuid, jsonb) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. `minha_jornada()` — uma fonte só, no servidor
--
-- ELA ESCREVE. É uma "leitura" que carimba `trilha_aberta_em` quando as duas
-- condições já valem — o caso comum, em que a aprovação veio antes da reunião e
-- o que faltava era só o relógio andar. Tempo não tem ator; alguém precisa
-- perceber, e o barato é perceber quando o aluno abre a plataforma.
--
-- O precedente no próprio schema é `academia.registrar_acesso()`, chamada pelo
-- layout a cada entrada. O carimbo é idempotente e monotônico, então chamar mil
-- vezes é igual a chamar uma.
--
-- E é AQUI, e não no browser, porque a regra depende do fuso de Brasília e já
-- estava reescrita três vezes em TypeScript com o relógio do cliente.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS academia.minha_jornada();

CREATE OR REPLACE FUNCTION academia.minha_jornada()
 RETURNS TABLE (
   etapa              text,
   etapa_efetiva      text,
   boas_vindas_ok     boolean,
   diagnostico_ok     boolean,
   devolutiva_ok      boolean,
   devolutiva_marcada boolean,
   relatorio_ok       boolean,
   trilha_aberta      boolean,
   abas               text[]
 )
 LANGUAGE plpgsql
 VOLATILE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_etapa     academia.etapa;
  v_bv        boolean;
  v_diag      boolean;
  v_devo      boolean;
  v_marcada   boolean;
  v_rel       boolean;
  v_trilha    boolean;
  v_abas      text[];
  v_efetiva   text;
BEGIN
  v_matricula := academia.my_matricula_id();

  -- Sem matrícula não há jornada. Devolve uma linha mesmo assim, com só as
  -- boas-vindas: um resultado vazio seria indistinguível de "ainda carregando",
  -- e a tela desenharia cadeado onde deveria esperar.
  IF v_matricula IS NULL THEN
    RETURN QUERY SELECT 'boas_vindas'::text, 'boas_vindas'::text,
                        false, false, false, false, false, false,
                        ARRAY['boas_vindas']::text[];
    RETURN;
  END IF;

  -- Carimba se já dá. Idempotente: só escreve na primeira vez.
  PERFORM academia.abrir_trilha_se_puder(v_matricula);

  SELECT m.etapa, m.trilha_aberta_em IS NOT NULL
    INTO v_etapa, v_trilha
    FROM academia.matriculas m WHERE m.id = v_matricula;

  -- BOAS-VINDAS: nenhum passo publicado por confirmar, E existe ao menos um
  -- passo publicado. A segunda metade espelha a tela do aluno: com zero vídeos
  -- cadastrados não há o que "concluir", e abrir tudo por falta de conteúdo
  -- seria liberar a plataforma inteira por um descuido do cadastro. Quem já
  -- passou desta etapa não volta atrás — daí o OR.
  v_bv := (v_etapa <> 'boas_vindas')
       OR (
            EXISTS (SELECT 1 FROM academia.boas_vindas_passos p WHERE p.is_published)
            AND NOT EXISTS (
              SELECT 1 FROM academia.boas_vindas_passos p
               WHERE p.is_published
                 AND NOT EXISTS (
                   SELECT 1 FROM academia.boas_vindas_progresso g
                    WHERE g.passo_id = p.id AND g.matricula_id = v_matricula
                 )
            )
          );

  v_diag := EXISTS (
    SELECT 1 FROM academia.diagnostico_sessoes s
     WHERE s.matricula_id = v_matricula AND s.status = 'concluido'
  );

  v_devo := academia.devolutiva_realizada(v_matricula);

  -- Existe devolutiva marcada e não cancelada, tenha ela ocorrido ou não. Sem
  -- este campo o cadeado da trilha não sabe se deve dizer "marque a sua
  -- devolutiva" ou "aguarde a devolutiva que você já marcou" — duas mensagens
  -- opostas para o mesmo `devolutiva_ok = false`.
  v_marcada := EXISTS (
    SELECT 1 FROM academia.meetings m
     WHERE m.matricula_id = v_matricula
       AND m.kind = 'devolutiva'
       AND m.status <> 'cancelled'
  );

  v_rel := v_devo AND EXISTS (
    SELECT 1 FROM academia.diagnostico_sessoes s
     WHERE s.matricula_id = v_matricula
       AND s.relatorio_status = 'approved'
       AND s.relatorio IS NOT NULL
  );

  v_abas := ARRAY['boas_vindas']::text[];
  IF v_bv THEN
    v_abas := v_abas || ARRAY['inicio', 'diagnostico']::text[];
  END IF;

  -- REUNIÕES abre com o diagnóstico OU com qualquer reunião marcada.
  --
  -- O "ou" não é conveniência: o CS marca conversa avulsa com aluno em
  -- QUALQUER etapa, e sem esta cláusula o aluno receberia o convite pelo Google
  -- e encontraria um cadeado ao abrir a Academia para achar o link. Esse é
  -- exatamente o defeito que o commit c819b3e7 consertou há três commits.
  IF v_diag OR EXISTS (
       SELECT 1 FROM academia.meetings m
        WHERE m.matricula_id = v_matricula AND m.status <> 'cancelled'
     ) THEN
    v_abas := v_abas || ARRAY['reunioes']::text[];
  END IF;

  IF v_trilha THEN
    v_abas := v_abas || ARRAY['trilha', 'suporte']::text[];
  END IF;

  -- A etapa que o aluno DE FATO alcançou. A guardada para em 'devolutiva' e
  -- nada a avança dali; sem isto, o cartão do Início mandaria esperar uma
  -- devolutiva que já aconteceu.
  v_efetiva := CASE
                 WHEN v_etapa = 'concluida' THEN 'concluida'
                 WHEN v_trilha THEN 'trilha'
                 WHEN v_diag THEN 'devolutiva'
                 WHEN v_bv THEN 'diagnostico'
                 ELSE 'boas_vindas'
               END;

  RETURN QUERY SELECT v_etapa::text, v_efetiva, v_bv, v_diag, v_devo, v_marcada,
                      v_rel, v_trilha, v_abas;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.minha_jornada() TO authenticated, service_role;

COMMENT ON FUNCTION academia.minha_jornada() IS
  'Os fatos da jornada do aluno e as abas liberadas. ATENÇÃO: ela ESCREVE — '
  'carimba trilha_aberta_em quando as condições já valem, porque metade delas '
  'é temporal e não tem ator que a escreva. Idempotente e monotônica.';
