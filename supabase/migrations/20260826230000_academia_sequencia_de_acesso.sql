-- Sequência de dias de acesso do aluno da Academia.
--
-- ┌─ POR QUE ESTE ARQUIVO FOI RENOMEADO ────────────────────────────────────┐
-- │ Ele nasceu como `20260826120000_academia_sequencia_de_acesso.sql` e     │
-- │ COLIDIU com `20260826120000_checkout_sem_prazo_de_acesso.sql`, que      │
-- │ entrou na main no mesmo dia com o mesmo carimbo.                        │
-- │                                                                         │
-- │ `version` é a chave de `supabase_migrations.schema_migrations`, então a │
-- │ primeira das duas a rodar grava a linha e a segunda é PULADA — e nunca  │
-- │ mais roda, porque a versão já consta como aplicada. Não houve erro em   │
-- │ lugar nenhum: o deploy passou verde e esta migração simplesmente não    │
-- │ existiu na produção. Conferido: `academia.acessos_diarios`,             │
-- │ `academia.sequencia` e `academia.registrar_acesso` não estavam lá.      │
-- │                                                                         │
-- │ Carimbo novo = versão nova = a integração aplica. Ao criar migração,    │
-- │ confira `ls supabase/migrations/ | tail` na main ATUALIZADA, não só no  │
-- │ seu branch.                                                             │
-- └─────────────────────────────────────────────────────────────────────────┘
--
-- A Academia não registrava PRESENÇA. `academia.atividade_log` grava marcos
-- (aula concluída, prova submetida), não visitas: quem entra, assiste meio
-- vídeo e sai não deixa uma linha. Não havia `last_seen_at`, contagem de
-- acessos, nem nada parecido em nenhum produto deste repositório.
--
-- Aqui entram duas tabelas e duas RPCs, e `staff_listar_alunos` ganha quatro
-- colunas para a aba Alunos mostrar o mesmo número que o aluno vê.
--
-- POR QUE NÃO REUSAR `atividade_log`: a tela de detalhe do aluno puxa os 200
-- últimos eventos para montar a trajetória. Um evento de acesso por dia por
-- aluno afogaria essa linha do tempo em ruído — em duas semanas o histórico
-- útil sai da tela. Fora que `log_evento` não tem GRANT para `authenticated`.
--
-- ┌─ O FUSO É ONDE ISTO QUEBRA ─────────────────────────────────────────────┐
-- │ `(now())::date` no servidor é UTC, e vira o dia seguinte A PARTIR DAS   │
-- │ 21h no horário de Brasília. Um aluno que estuda às 22h teria o acesso   │
-- │ contado em "amanhã" — e no dia seguinte a sequência quebraria SOZINHA,  │
-- │ porque o dia de ontem nunca teria sido registrado.                      │
-- │                                                                         │
-- │ Por isso o dia sai sempre de                                            │
-- │   (now() AT TIME ZONE 'America/Sao_Paulo')::date                        │
-- │ e volta para o front já como `date`. Mesma forma que                    │
-- │ `academia.data_minima_devolutiva()` usa, pela mesma razão registrada lá:│
-- │ "a data sai daqui, e não do relógio do browser, porque o cliente é      │
-- │ parte hostil".                                                          │
-- └─────────────────────────────────────────────────────────────────────────┘

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. A verdade: um dia, uma linha
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS academia.acessos_diarios (
  matricula_id uuid NOT NULL REFERENCES academia.matriculas(id) ON DELETE CASCADE,
  dia          date NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (matricula_id, dia)
);

COMMENT ON TABLE academia.acessos_diarios IS
  'Um dia de acesso do aluno, uma linha. É a fonte da verdade da sequência: '
  '`academia.sequencia` é derivada daqui e pode ser reconstruída a partir daqui '
  'se a regra da sequência mudar.';
COMMENT ON COLUMN academia.acessos_diarios.dia IS
  'Dia em America/Sao_Paulo, nunca UTC. Ver o cabeçalho da migração.';

ALTER TABLE academia.acessos_diarios ENABLE ROW LEVEL SECURITY;

-- Só leitura: quem escreve é a RPC `SECURITY DEFINER`. Sem policy de
-- INSERT/UPDATE/DELETE a RLS nega por omissão, então nem o próprio aluno
-- consegue forjar um dia de acesso pela Data API.
-- `DROP` antes do `CREATE`: policy não tem `IF NOT EXISTS`, e uma migração
-- que estoura no meio trava a fila de deploy inteira da produção.
DROP POLICY IF EXISTS "academia.acessos_diarios: aluno lê o próprio, staff lê tudo" ON academia.acessos_diarios;
CREATE POLICY "academia.acessos_diarios: aluno lê o próprio, staff lê tudo"
  ON academia.acessos_diarios FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_staff());

GRANT SELECT ON academia.acessos_diarios TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. O agregado mantido
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS academia.sequencia (
  matricula_id           uuid PRIMARY KEY REFERENCES academia.matriculas(id) ON DELETE CASCADE,
  ultimo_dia             date NOT NULL,
  streak_atual           integer NOT NULL DEFAULT 1,
  streak_recorde         integer NOT NULL DEFAULT 1,
  total_dias             integer NOT NULL DEFAULT 1,
  ultimo_marco_celebrado integer NOT NULL DEFAULT 0,
  updated_at             timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE academia.sequencia IS
  'Agregado por matrícula, mantido por academia.registrar_acesso(). Derivado de '
  'academia.acessos_diarios.';
COMMENT ON COLUMN academia.sequencia.streak_atual IS
  'ATENÇÃO: este número ENVELHECE. Quem acessou pela última vez há cinco dias '
  'continua com o valor antigo gravado aqui. A sequência que vale é a efetiva — '
  'zero quando ultimo_dia < ontem — e ela é calculada nas RPCs, nunca no cliente.';
COMMENT ON COLUMN academia.sequencia.streak_recorde IS
  'A melhor sequência já alcançada. Nunca diminui: é o que sobra quando uma '
  'semana ruim na empresa zera o contador.';
COMMENT ON COLUMN academia.sequencia.ultimo_marco_celebrado IS
  'Maior múltiplo de 5 já comemorado. É o que impede o pop-up de repetir.';

ALTER TABLE academia.sequencia ENABLE ROW LEVEL SECURITY;

-- `DROP` antes do `CREATE`: policy não tem `IF NOT EXISTS`, e uma migração
-- que estoura no meio trava a fila de deploy inteira da produção.
DROP POLICY IF EXISTS "academia.sequencia: aluno lê a própria, staff lê tudo" ON academia.sequencia;
CREATE POLICY "academia.sequencia: aluno lê a própria, staff lê tudo"
  ON academia.sequencia FOR SELECT TO authenticated
  USING (matricula_id = academia.my_matricula_id() OR academia.is_staff());

GRANT SELECT ON academia.sequencia TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Registrar o acesso de hoje
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION academia.registrar_acesso()
 RETURNS TABLE (
   streak_atual   integer,
   streak_recorde integer,
   total_dias     integer,
   dia            date,
   marco          integer
 )
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_hoje      date;
  v_novo_dia  boolean;
  v_linha     academia.sequencia%ROWTYPE;
BEGIN
  v_matricula := academia.my_matricula_id();
  -- Staff não tem matrícula, e o layout da Academia é o mesmo para os dois.
  -- Zero linhas em vez de exceção: entrar como equipe não é erro.
  IF v_matricula IS NULL THEN RETURN; END IF;

  v_hoje := (now() AT TIME ZONE 'America/Sao_Paulo')::date;

  INSERT INTO academia.acessos_diarios (matricula_id, dia)
  VALUES (v_matricula, v_hoje)
  ON CONFLICT DO NOTHING;
  v_novo_dia := FOUND;

  IF v_novo_dia THEN
    INSERT INTO academia.sequencia AS s
      (matricula_id, ultimo_dia, streak_atual, streak_recorde, total_dias)
    VALUES (v_matricula, v_hoje, 1, 1, 1)
    ON CONFLICT (matricula_id) DO UPDATE
      SET streak_atual = CASE WHEN s.ultimo_dia = v_hoje - 1
                              THEN s.streak_atual + 1
                              ELSE 1 END,
          -- `greatest` com o valor recém-calculado, e não com s.streak_atual:
          -- o recorde precisa incluir o dia de hoje.
          streak_recorde = greatest(
            s.streak_recorde,
            CASE WHEN s.ultimo_dia = v_hoje - 1 THEN s.streak_atual + 1 ELSE 1 END
          ),
          total_dias = s.total_dias + 1,
          ultimo_dia = v_hoje,
          updated_at = now();
  END IF;

  SELECT * INTO v_linha FROM academia.sequencia WHERE matricula_id = v_matricula;
  IF NOT FOUND THEN RETURN; END IF;

  RETURN QUERY SELECT
    -- A efetiva, não a gravada. Sem isto, quem sumiu por uma semana e abre a
    -- plataforma veria a sequência antiga intacta até o registro do dia rodar.
    CASE WHEN v_linha.ultimo_dia >= v_hoje - 1 THEN v_linha.streak_atual ELSE 0 END,
    v_linha.streak_recorde,
    v_linha.total_dias,
    v_linha.ultimo_dia,
    -- O marco só aparece uma vez. Ele é confirmado por marcar_marco_visto(),
    -- e não aqui, de propósito: se o aluno fechar o navegador antes de ver o
    -- pop-up, o marco volta na próxima entrada em vez de se perder.
    CASE
      WHEN v_linha.ultimo_dia >= v_hoje - 1
       AND v_linha.streak_atual > 0
       AND v_linha.streak_atual % 5 = 0
       AND v_linha.streak_atual > v_linha.ultimo_marco_celebrado
      THEN v_linha.streak_atual
      ELSE NULL
    END;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.registrar_acesso() TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. O aluno viu o pop-up
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION academia.marcar_marco_visto(p_marco integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN RETURN; END IF;

  -- `greatest` para uma resposta atrasada de um marco menor não REBOBINAR o
  -- que já foi comemorado — o que faria o pop-up de 10 voltar depois do de 15.
  UPDATE academia.sequencia
     SET ultimo_marco_celebrado = greatest(ultimo_marco_celebrado, p_marco),
         updated_at = now()
   WHERE matricula_id = v_matricula;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.marcar_marco_visto(integer) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. A aba Alunos passa a ver os mesmos números
-- ─────────────────────────────────────────────────────────────────────────────
--
-- `staff_listar_alunos` é RETURNS TABLE, e o Postgres recusa CREATE OR REPLACE
-- que mude o tipo de retorno (42P13). Daí o DROP — e por isso o GRANT precisa
-- ser reemitido logo abaixo, senão a tela da equipe quebra com "permission
-- denied for function" no deploy.

DROP FUNCTION IF EXISTS academia.staff_listar_alunos();

CREATE FUNCTION academia.staff_listar_alunos()
 RETURNS TABLE (
   matricula_id      uuid,
   user_id           uuid,
   company_id        uuid,
   nome              text,
   email             text,
   empresa           text,
   status            text,
   etapa             text,
   aulas_concluidas  integer,
   total_aulas       integer,
   diagnostico_score numeric,
   ultima_atividade  timestamptz,
   started_at        timestamptz,
   dias_acesso       integer,
   streak_atual      integer,
   streak_recorde    integer,
   ultimo_acesso     date
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
DECLARE v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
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
  SELECT
    mt.id,
    mt.user_id,
    mt.company_id,
    p.full_name,
    p.email,
    c.name,
    mt.status::text,
    mt.etapa::text,
    (SELECT count(*)::integer FROM academia.aula_completions ac WHERE ac.matricula_id = mt.id),
    (SELECT n FROM total),
    (SELECT s.overall_score FROM academia.diagnostico_sessoes s
      WHERE s.matricula_id = mt.id AND s.status = 'concluido'
      ORDER BY s.completed_at DESC NULLS LAST LIMIT 1),
    (SELECT max(l.occurred_at) FROM academia.atividade_log l WHERE l.matricula_id = mt.id),
    mt.started_at,
    coalesce(sq.total_dias, 0),
    -- A efetiva, calculada com o "hoje" do servidor. O valor gravado envelhece:
    -- sem este CASE, um aluno que sumiu há duas semanas apareceria para a
    -- equipe com a sequência que tinha no dia em que parou.
    CASE WHEN sq.ultimo_dia >= v_hoje - 1 THEN sq.streak_atual ELSE 0 END,
    coalesce(sq.streak_recorde, 0),
    sq.ultimo_dia
  FROM academia.matriculas mt
  LEFT JOIN shared.profiles p ON p.id = mt.user_id
  LEFT JOIN shared.companies c ON c.id = mt.company_id
  LEFT JOIN academia.sequencia sq ON sq.matricula_id = mt.id
  ORDER BY (SELECT max(l.occurred_at) FROM academia.atividade_log l
             WHERE l.matricula_id = mt.id) DESC NULLS LAST;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_listar_alunos() TO authenticated, service_role;
