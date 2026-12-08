-- Academia do Gestor — a devolutiva vai para o especialista da DOR do aluno.
--
-- Antes desta migração a devolutiva era distribuída por rodízio puro: quem
-- estava há mais tempo sem receber pegava o próximo aluno, seja qual fosse o
-- resultado do diagnóstico. Um dono cujo diagnóstico gritou "financeiro" caía
-- com a professora de marketing porque era a vez dela.
--
-- Agora a área em que o aluno foi PIOR escolhe o professor, e o rodízio passa a
-- desempatar DENTRO da área. Três peças novas:
--
--   1. `area_do_titulo`   — de que área é um bloco do diagnóstico.
--   2. `area_da_dor`      — em que área o aluno foi pior.
--   3. `professor_da_vez(area)` — a fila, restrita a quem cobre aquela área.
--
-- POR QUE NO SQL, e não no TypeScript da edge function: são três leitores da
-- mesma regra — a listagem de horários, a confirmação do agendamento, e a tela
-- do aluno (que já mostra "a conversa vai começar por Marketing" na lista de
-- preparação). Em TypeScript seriam duas cópias, e a divergência apareceria do
-- pior jeito possível: a tela dizendo "vamos falar de Marketing" e a reunião
-- marcada com o professor de finanças. É o mesmo argumento que pôs
-- `professor_da_vez` no SQL em 20260828120000.
--
-- REGRA ESTRITA, por decisão de produto: se a área da dor é conhecida e NENHUM
-- professor a cobre, o aluno não recebe horário nenhum — em vez de cair com
-- alguém de outra área. A contrapartida é operacional e está na tela do pool:
-- área descoberta trava o agendamento de quem tem aquela dor, e o painel avisa.
-- A ÚNICA queda para o pool inteiro é quando a área NÃO foi identificada
-- (`geral`) — aí não há especialista a preferir, e recusar seria travar o
-- produto por um título de bloco que ninguém classificou.

-- ═══════════════════════════════════════════════════════════════════════════
-- 1. De que área é um bloco do diagnóstico
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Os blocos NÃO TÊM TAXONOMIA: não existe coluna de categoria, e o `slug` é
-- derivado do título por slugify na importação. O que existe é `title`, texto
-- livre de quem cadastrou ("[demo] Gestão Financeira", "Marketing e Aquisição").
-- O casamento é por palavra-chave sobre o título normalizado.
--
-- O CASAMENTO É POR CONTAGEM, e a ordem da lista é o desempate: "Processo de
-- apuração de custo e margem" bate em processos (1) e financeiro (2), e ganha
-- financeiro. Com primeira-que-bate o aluno cairia no professor errado sem
-- ninguém notar.
--
-- Espelha `PREPARACAO_POR_AREA`/`PALAVRAS` de src/lib/academia/preparacao-devolutiva.ts,
-- que a partir desta entrega NÃO classifica mais nada — a tela lê a área daqui.

CREATE OR REPLACE FUNCTION academia.area_do_titulo(p_title text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'academia', 'pg_temp'
AS $$
  WITH normalizado AS (
    -- Minúsculas, sem acento, sem o prefixo `[demo]` que o seed usa.
    SELECT btrim(regexp_replace(
             translate(
               lower(regexp_replace(coalesce(p_title, ''), '\[[^\]]*\]', ' ', 'g')),
               'áàâãäéèêëíìîïóòôõöúùûüçñ',
               'aaaaaeeeeiiiiooooouuuucn'),
             '\s+', ' ', 'g')) AS t
  ),
  areas(area, ordem, palavras) AS (
    VALUES
      ('financeiro', 1, ARRAY['financ','caixa','custo','preco','margem','lucro','faturamento','contabil']),
      ('marketing',  2, ARRAY['marketing','aquisic','divulg','trafego','midia','marca','publicidade','redes sociais']),
      ('vendas',     3, ARRAY['venda','comercial','conversao','funil','prospec','negocia','ticket']),
      ('pessoas',    4, ARRAY['pessoa','equipe','time','lideran','contrat','cultura','delega','rh']),
      ('processos',  5, ARRAY['processo','operac','rotina','padroniz','qualidade','retrabalho'])
  ),
  acertos AS (
    SELECT a.area, a.ordem,
           (SELECT count(*) FROM unnest(a.palavras) w WHERE n.t LIKE '%' || w || '%') AS n
      FROM areas a, normalizado n
     WHERE n.t <> ''
  )
  SELECT coalesce(
    (SELECT area FROM acertos WHERE n > 0 ORDER BY n DESC, ordem ASC LIMIT 1),
    'geral');
$$;

COMMENT ON FUNCTION academia.area_do_titulo(text) IS
  'Área de um bloco do diagnóstico, pelo título (financeiro|marketing|vendas|'
  'pessoas|processos|geral). Casamento por contagem de palavras-chave; a ordem '
  'da lista desempata. `geral` = nada casou.';

GRANT EXECUTE ON FUNCTION academia.area_do_titulo(text) TO authenticated, service_role;

-- ═══════════════════════════════════════════════════════════════════════════
-- 2. Em que área o aluno foi pior
-- ═══════════════════════════════════════════════════════════════════════════
--
-- USA `raw_score`, E NÃO `weighted_score`. O gerador do relatório
-- (`generate-academia-relatorio`) ordena os pilares por `raw_score`; ordenar
-- aqui por `weighted_score` faria o aluno ser mandado para um especialista de
-- uma área diferente da que o relatório prioriza sempre que algum peso de bloco
-- não fosse 1.0.
--
-- Bloco sem nota não concorre: não foi respondido ou não foi pontuado (pergunta
-- de texto não tem `raw_score`), e tratar ausência como zero elegeria justamente
-- o que não foi medido.
--
-- Empate resolvido por `order_index` — a ordem canônica do banco. Sem isso a
-- área poderia trocar entre duas leituras, e o aluno veria uma na tela de
-- preparação e outra no agendamento.

CREATE OR REPLACE FUNCTION academia.area_da_dor(p_matricula_id uuid)
 RETURNS TABLE(area text, bloco_id uuid, bloco_titulo text, nota numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  WITH sessao AS (
    SELECT s.id
      FROM academia.diagnostico_sessoes s
     WHERE s.matricula_id = p_matricula_id
       AND s.status = 'concluido'
     ORDER BY s.completed_at DESC NULLS LAST
     LIMIT 1
  )
  SELECT academia.area_do_titulo(b.title), b.id, b.title, sc.raw_score
    FROM academia.diagnostico_bloco_scores sc
    JOIN academia.diagnostico_blocos b ON b.id = sc.bloco_id
   WHERE sc.sessao_id = (SELECT id FROM sessao)
     AND sc.raw_score IS NOT NULL
   ORDER BY sc.raw_score ASC, b.order_index ASC
   LIMIT 1;
$$;

COMMENT ON FUNCTION academia.area_da_dor(uuid) IS
  'A área em que o aluno foi pior no último diagnóstico concluído — é ela que '
  'escolhe o professor da devolutiva. Zero linhas = sem diagnóstico concluído '
  'ou sem bloco pontuado.';

GRANT EXECUTE ON FUNCTION academia.area_da_dor(uuid) TO service_role;

-- A mesma coisa para o próprio aluno, que precisa dela na lista de preparação
-- ("a conversa vai começar por Marketing"). Sem esta, a tela recalcularia a
-- área no browser — a segunda cópia que esta migração existe para eliminar.
CREATE OR REPLACE FUNCTION academia.minha_area_da_dor()
 RETURNS TABLE(area text, bloco_id uuid, bloco_titulo text, nota numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT * FROM academia.area_da_dor(academia.my_matricula_id());
$$;

COMMENT ON FUNCTION academia.minha_area_da_dor() IS
  'A área da dor do aluno logado. Mesma fonte que o agendamento usa para '
  'escolher o professor — é o que impede a tela de prometer uma área e a '
  'reunião acontecer com o especialista de outra.';

GRANT EXECUTE ON FUNCTION academia.minha_area_da_dor() TO authenticated, service_role;

-- ═══════════════════════════════════════════════════════════════════════════
-- 3. Área da dor → especialidade do consultor
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Reusa `shared.consultant_specialties`, que já existe, já tem UI de edição
-- (EditUsuarioDialog) e vive em `shared` exatamente para outros produtos
-- consumirem. Não há cadastro novo de especialidade para a Academia.
--
-- TABELA e não CASE dentro da função: a operação vai querer mexer nisto (um
-- especialista de `planejamento_estrategico` atendendo a dor de `processos`,
-- por exemplo) sem uma migração de função. N:N por desenho.
--
-- `geral` não tem linha, de propósito: é "não identificamos a área", e o
-- tratamento dela é queda para o pool inteiro — ver `professores_da_area`.

CREATE TABLE IF NOT EXISTS academia.especialidade_da_area (
  area       text NOT NULL CHECK (area IN ('financeiro','marketing','vendas','pessoas','processos')),
  specialty  text NOT NULL REFERENCES shared.specialties(slug) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (area, specialty)
);

COMMENT ON TABLE academia.especialidade_da_area IS
  'Que especialidade (shared.specialties) atende cada área de dor do '
  'diagnóstico da Academia. Área sem nenhum professor com a especialidade '
  'correspondente TRAVA o agendamento de quem tem aquela dor — o painel do '
  'pool avisa.';

INSERT INTO academia.especialidade_da_area (area, specialty) VALUES
  ('financeiro', 'financeiro'),
  ('marketing',  'marketing'),
  ('vendas',     'comercial'),
  ('pessoas',    'rh'),
  ('processos',  'processos')
ON CONFLICT (area, specialty) DO NOTHING;

ALTER TABLE academia.especialidade_da_area ENABLE ROW LEVEL SECURITY;

-- Leitura para staff interno (o painel do pool mostra o mapa); escrita só admin.
DROP POLICY IF EXISTS academia_esp_area_read ON academia.especialidade_da_area;
CREATE POLICY academia_esp_area_read ON academia.especialidade_da_area
  FOR SELECT TO authenticated USING (academia.is_staff());

DROP POLICY IF EXISTS academia_esp_area_write ON academia.especialidade_da_area;
CREATE POLICY academia_esp_area_write ON academia.especialidade_da_area
  FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

GRANT SELECT ON TABLE academia.especialidade_da_area TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE academia.especialidade_da_area TO service_role;

-- ═══════════════════════════════════════════════════════════════════════════
-- 4. Quem pode receber a devolutiva DESTA dor
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Os mesmos elegíveis de sempre (pool ativo, papel professor, Google Calendar
-- conectado), filtrados por especialidade. Duas quedas para o pool inteiro, e
-- só duas:
--
--   • `p_area IS NULL` — quem chama não sabe a área (diagnóstico não concluído,
--     ou uma reunião que não é a devolutiva).
--   • `p_area = 'geral'` — o título do bloco não casou com área nenhuma.
--
-- Área conhecida SEM professor que a cubra devolve VAZIO, e o aluno fica sem
-- horário. É a regra estrita, e é deliberada.

CREATE OR REPLACE FUNCTION academia.professores_da_area(p_area text)
 RETURNS TABLE(user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT e.user_id
    FROM academia.professores_elegiveis() e
   WHERE p_area IS NULL
      OR p_area = 'geral'
      OR EXISTS (
           SELECT 1
             FROM shared.consultant_specialties cs
             JOIN academia.especialidade_da_area ea ON ea.specialty = cs.specialty
            WHERE cs.user_id = e.user_id
              AND ea.area = p_area
         );
$$;

COMMENT ON FUNCTION academia.professores_da_area(text) IS
  'Professores elegíveis que cobrem a área da dor. NULL ou ''geral'' = o pool '
  'inteiro (não há especialista a preferir). Área conhecida e descoberta '
  'devolve vazio de propósito.';

-- Só service_role, como `professores_elegiveis()`: a lista nominal de quem
-- atende não é informação de cliente. Quem precisa dela lá de dentro
-- (`professor_da_vez`, `proxima_vez_por_area`) é SECURITY DEFINER e chama na
-- identidade do dono, sem depender deste grant.
GRANT EXECUTE ON FUNCTION academia.professores_da_area(text) TO service_role;

-- ═══════════════════════════════════════════════════════════════════════════
-- 5. A fila, agora por área
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Mesma fila de 20260828120000, com um filtro a mais. Tudo que estava escrito lá
-- continua valendo e vale a pena repetir o porquê:
--
--   • derivada das próprias reuniões, sem ponteiro guardado — ponteiro
--     dessincroniza quando alguém entra ou sai do pool;
--   • `created_at` e não `session_date` — a vez é consumida quando a reunião é
--     MARCADA;
--   • cancelada não conta, `NULLS FIRST` põe quem nunca recebeu na frente.
--
-- A CONTAGEM DE REUNIÕES NÃO É FILTRADA POR ÁREA, de propósito: quem cobre
-- finanças e marketing e acabou de receber uma devolutiva de marketing vai para
-- o fim das DUAS filas. Contar por área daria a essa pessoa duas vezes mais
-- reuniões que os outros — a fila existe para repartir carga, e a carga é uma só.
--
-- O JOIN com `cs_pool` fixa `papel = 'professor'`: desde que a mesma pessoa pode
-- ser professor E CS (20260901180000), a chave da tabela é o par, e um join só
-- por `user_id` duplicava a linha de quem tem os dois papéis.

CREATE OR REPLACE FUNCTION academia.professor_da_vez(p_area text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT a.user_id
    FROM academia.professores_da_area(p_area) a
    JOIN academia.cs_pool cp
      ON cp.user_id = a.user_id AND cp.papel = 'professor'
    LEFT JOIN LATERAL (
      SELECT max(m.created_at) AS ultima
        FROM academia.meetings m
       WHERE m.consultant_user_id = a.user_id
         AND m.status <> 'cancelled'
         AND m.kind = 'devolutiva'
    ) u ON true
   ORDER BY u.ultima ASC NULLS FIRST, cp.added_at, a.user_id
   LIMIT 1;
$$;

COMMENT ON FUNCTION academia.professor_da_vez(text) IS
  'De quem é a próxima devolutiva da área informada. Rodízio idêntico ao de '
  'academia.professor_da_vez(), restrito a quem cobre a área. NULL = ninguém '
  'cobre essa dor (ou pool vazio) — e aí o aluno não recebe horário.';

GRANT EXECUTE ON FUNCTION academia.professor_da_vez(text) TO authenticated, service_role;

-- A versão sem argumento passa a ser um atalho para "sem área" — pool inteiro.
-- Mantida porque o painel do admin e qualquer chamada antiga dependem dela, e
-- reimplementar a fila aqui seria a segunda cópia de novo.
CREATE OR REPLACE FUNCTION academia.professor_da_vez()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT academia.professor_da_vez(NULL::text);
$$;

COMMENT ON FUNCTION academia.professor_da_vez() IS
  'De quem é a próxima devolutiva ignorando a área — o pool inteiro. Desde a '
  'devolutiva por especialista, o agendamento usa a variante com área; esta '
  'serve o painel do admin e o caso de área não identificada.';

-- ═══════════════════════════════════════════════════════════════════════════
-- 6. O painel do admin precisa ver a fila POR ÁREA
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Sem isto a equipe não tem como saber que a dor "financeiro" está sem ninguém
-- — e o sintoma que chega é um aluno reclamando de tela vazia, sem nada na
-- interface que explique. `professores` = 0 é exatamente o alarme.

CREATE OR REPLACE FUNCTION academia.proxima_vez_por_area()
 RETURNS TABLE(area text, professores integer, proximo_user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT a.area,
         (SELECT count(*)::integer FROM academia.professores_da_area(a.area)),
         academia.professor_da_vez(a.area)
    FROM (SELECT DISTINCT ea.area FROM academia.especialidade_da_area ea) a
   -- SECURITY DEFINER devolvendo nome de quem atende: o filtro de quem pode ver
   -- precisa estar AQUI DENTRO, porque o definer ignora a RLS da tabela.
   WHERE academia.is_staff()
   ORDER BY a.area;
$$;

COMMENT ON FUNCTION academia.proxima_vez_por_area() IS
  'Para o painel do pool: quantos professores cobrem cada área da dor e de quem '
  'é a próxima devolutiva em cada uma. Área com 0 professores trava o '
  'agendamento de quem tem aquela dor.';

REVOKE ALL ON FUNCTION academia.proxima_vez_por_area() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academia.proxima_vez_por_area() TO authenticated, service_role;

-- ═══════════════════════════════════════════════════════════════════════════
-- 7. A reunião registra a dor que a gerou
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Sem a coluna, "por que esta reunião foi para esta pessoa" só é respondível
-- recalculando — e o diagnóstico pode ter sido refeito no meio. Também é o que
-- deixa o professor abrir a agenda e ver do que a conversa vai tratar.

ALTER TABLE academia.meetings ADD COLUMN IF NOT EXISTS area_dor text;

COMMENT ON COLUMN academia.meetings.area_dor IS
  'Área em que o aluno foi pior no diagnóstico, congelada no instante do '
  'agendamento — é ela que escolheu o professor. NULL em reuniões anteriores à '
  'devolutiva por especialista, e nas que não são devolutiva.';
