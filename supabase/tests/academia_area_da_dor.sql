-- A devolutiva vai para o especialista da DOR do aluno — migração
-- 20260921200000_academia_devolutiva_com_especialista_da_dor.
--
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres < supabase/tests/academia_area_da_dor.sql
--
-- Re-executável. NÃO rode contra produção.
--
-- O que precisa ficar travado:
--
--   1. De que área é um bloco, pelo título. Os casos vieram do teste TypeScript
--      de `areaDoTitulo`, que deixou de existir quando a regra virou SQL — se
--      esta seção não estivesse aqui, a classificação teria ficado sem teste
--      nenhum.
--   2. Qual bloco é a dor: menor `raw_score`, bloco sem nota não concorre,
--      empate estável pela ordem do banco.
--   3. A regra ESTRITA: área sem especialista não cai em outro professor —
--      devolve NULL, e o aluno fica sem horário. É a parte que, se afrouxar sem
--      querer, manda o dono com dor de caixa conversar com o de marketing.
--   4. O rodízio continua girando DENTRO da área.

\set ON_ERROR_STOP on
\set QUIET on

BEGIN;
DELETE FROM academia.meetings;
DELETE FROM academia.diagnostico_bloco_scores;
DELETE FROM academia.diagnostico_respostas;
DELETE FROM academia.diagnostico_sessoes;
DELETE FROM academia.diagnostico_perguntas;
DELETE FROM academia.diagnostico_blocos;
DELETE FROM academia.atividade_log;
DELETE FROM academia.matriculas;
DELETE FROM academia.cs_pool;
DELETE FROM shared.consultant_specialties
 WHERE user_id::text LIKE 'ad000000-%';
DELETE FROM shared.company_entitlements WHERE product='academia';
DELETE FROM shared.user_roles_v2 WHERE product='academia';

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
VALUES
  ('ad000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin.ad@test.local','',now(),now()),
  ('ad000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ana.ad@test.local','',now(),now()),
  ('ad000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','bruno.ad@test.local','',now(),now()),
  ('ad000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','carla.ad@test.local','',now(),now()),
  ('ad000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','diana.ad@test.local','',now(),now()),
  ('ad000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno.ad@test.local','',now(),now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name) VALUES
  ('ad000000-0000-0000-0000-000000000001','admin.ad@test.local','Admin'),
  ('ad000000-0000-0000-0000-000000000002','ana.ad@test.local','Ana Financeiro'),
  ('ad000000-0000-0000-0000-000000000003','bruno.ad@test.local','Bruno Marketing'),
  ('ad000000-0000-0000-0000-000000000004','carla.ad@test.local','Carla Sem Especialidade'),
  ('ad000000-0000-0000-0000-000000000005','diana.ad@test.local','Diana Financeiro'),
  ('ad000000-0000-0000-0000-000000000006','aluno.ad@test.local','Aluno')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.companies (id, name) VALUES
  ('bd000000-0000-0000-0000-000000000001','Empresa Area Da Dor')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('bd000000-0000-0000-0000-000000000001','ad000000-0000-0000-0000-000000000006')
ON CONFLICT DO NOTHING;
INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('ad000000-0000-0000-0000-000000000001','vanguard','admin')
ON CONFLICT DO NOTHING;

-- Sem Google Calendar ninguém é elegível — é o BRL-337, e vale igual aqui.
INSERT INTO public.staff_profiles (id, google_calendar_connected) VALUES
  ('ad000000-0000-0000-0000-000000000002', true),
  ('ad000000-0000-0000-0000-000000000003', true),
  ('ad000000-0000-0000-0000-000000000004', true),
  ('ad000000-0000-0000-0000-000000000005', true)
ON CONFLICT (id) DO UPDATE SET google_calendar_connected = true;

-- `added_at` crescente: é o desempate do rodízio entre quem nunca recebeu.
INSERT INTO academia.cs_pool (user_id, papel, added_at) VALUES
  ('ad000000-0000-0000-0000-000000000002','professor', now() - interval '4 hours'),
  ('ad000000-0000-0000-0000-000000000003','professor', now() - interval '3 hours'),
  ('ad000000-0000-0000-0000-000000000004','professor', now() - interval '2 hours'),
  ('ad000000-0000-0000-0000-000000000005','professor', now() - interval '1 hour');

-- Carla fica de fora de propósito: professora do pool, sem especialidade.
INSERT INTO shared.consultant_specialties (user_id, specialty) VALUES
  ('ad000000-0000-0000-0000-000000000002','financeiro'),
  ('ad000000-0000-0000-0000-000000000003','marketing'),
  ('ad000000-0000-0000-0000-000000000005','financeiro')
ON CONFLICT DO NOTHING;
COMMIT;

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"ad000000-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT public.grant_company_product('bd000000-0000-0000-0000-000000000001','academia');
COMMIT;

\set QUIET off

\echo ''
\echo '=== 1. AREA_DO_TITULO: os casos que vieram do teste TypeScript ==='
\echo '--- as cinco areas pelos titulos que a Academia usa ---'
SELECT academia.area_do_titulo('Gestão Financeira')  AS financeiro,
       academia.area_do_titulo('Marketing')          AS marketing,
       academia.area_do_titulo('Vendas')             AS vendas,
       academia.area_do_titulo('Gestão de Pessoas')  AS pessoas,
       academia.area_do_titulo('Processos')          AS processos;

\echo '--- prefixo [demo] do seed nao atrapalha; caixa e acento nao importam ---'
SELECT academia.area_do_titulo('[demo] Gestão Financeira') AS demo_financeiro,
       academia.area_do_titulo('MARKETING E AQUISIÇÃO')    AS caixa_alta,
       academia.area_do_titulo('OPERACOES')                AS sem_acento,
       academia.area_do_titulo('Operações')                AS com_acento;

\echo '--- titulos reais, com a area no meio da frase ---'
SELECT academia.area_do_titulo('Bloco 3 — Controle de Caixa e Precificação') AS caixa,
       academia.area_do_titulo('Liderança e delegação no dia a dia')         AS lideranca;

-- O caso que justifica contar palavras em vez de parar na primeira que bate:
-- bate em processos (1) e financeiro (2), e o certo é financeiro.
\echo '--- desempate por CONTAGEM, nao pela primeira que bate ---'
SELECT academia.area_do_titulo('Processo de apuração de custo e margem') AS deve_ser_financeiro;

\echo '--- nada casou: geral (nunca uma area errada) ---'
SELECT academia.area_do_titulo('Bloco 1')             AS sem_palavra,
       academia.area_do_titulo('Compliance e jurídico') AS fora_do_vocabulario,
       academia.area_do_titulo('')                    AS vazio,
       academia.area_do_titulo('[demo]')              AS so_prefixo,
       academia.area_do_titulo(NULL)                  AS nulo;

-- ───────────────────────────────────────────────────────────────────────────
-- Conteúdo do diagnóstico. Os scores entram direto: o que está sob teste aqui
-- é a escolha da área, e o fluxo de responder/concluir tem o teste dele em
-- academia_bloco3a_jornada.sql.
-- ───────────────────────────────────────────────────────────────────────────
BEGIN;
INSERT INTO academia.diagnostico_blocos (id, title, slug, order_index, is_published) VALUES
  ('cd000000-0000-0000-0000-000000000001','Gestão Financeira','gestao-financeira',0,true),
  ('cd000000-0000-0000-0000-000000000002','Marketing e Aquisição','marketing-aquisicao',1,true),
  ('cd000000-0000-0000-0000-000000000003','Bloco 1','bloco-1',2,true);

INSERT INTO academia.diagnostico_sessoes (id, matricula_id, user_id, company_id, status, completed_at)
SELECT 'dd000000-0000-0000-0000-000000000001', m.id, m.user_id, m.company_id, 'concluido', now()
  FROM academia.matriculas m;

-- Financeiro é a pior nota; Marketing tem nota melhor; "Bloco 1" ficou SEM nota
-- (não foi respondido) e por isso não pode concorrer, mesmo sendo o último.
INSERT INTO academia.diagnostico_bloco_scores (sessao_id, bloco_id, raw_score) VALUES
  ('dd000000-0000-0000-0000-000000000001','cd000000-0000-0000-0000-000000000001', 1.80),
  ('dd000000-0000-0000-0000-000000000001','cd000000-0000-0000-0000-000000000002', 3.40),
  ('dd000000-0000-0000-0000-000000000001','cd000000-0000-0000-0000-000000000003', NULL);
COMMIT;

\echo ''
\echo '=== 2. AREA_DA_DOR: o bloco de menor nota manda ==='
SELECT area, bloco_titulo, nota
  FROM academia.area_da_dor((SELECT id FROM academia.matriculas));

\echo '--- o aluno le a mesma coisa pela propria RPC ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"ad000000-0000-0000-0000-000000000006","role":"authenticated"}';
SELECT area, bloco_titulo FROM academia.minha_area_da_dor();
ROLLBACK;

\echo '--- bloco sem nota nao concorre, mesmo sendo o pior possivel ---'
BEGIN;
UPDATE academia.diagnostico_bloco_scores SET raw_score = 4.90
 WHERE bloco_id = 'cd000000-0000-0000-0000-000000000001';
SELECT area AS area_sem_o_financeiro
  FROM academia.area_da_dor((SELECT id FROM academia.matriculas));
ROLLBACK;

\echo '--- empate e estavel: vence o primeiro na ordem do banco (order_index) ---'
BEGIN;
UPDATE academia.diagnostico_bloco_scores SET raw_score = 2.50
 WHERE bloco_id IN ('cd000000-0000-0000-0000-000000000001','cd000000-0000-0000-0000-000000000002');
SELECT area AS vencedor_do_empate
  FROM academia.area_da_dor((SELECT id FROM academia.matriculas));
ROLLBACK;

\echo ''
\echo '=== 3. QUEM COBRE CADA AREA ==='
\echo '--- financeiro: Ana e Diana. Carla (sem especialidade) fica de fora ---'
SELECT p.full_name
  FROM academia.professores_da_area('financeiro') a
  JOIN shared.profiles p ON p.id = a.user_id
 ORDER BY 1;

\echo '--- vendas: NINGUEM. E o caso que trava o agendamento de proposito ---'
SELECT count(*) AS professores_de_vendas FROM academia.professores_da_area('vendas');
SELECT academia.professor_da_vez('vendas') IS NULL AS sem_especialista_devolve_null;

\echo '--- area nao identificada (geral) e NULL caem no pool inteiro ---'
SELECT count(*) AS na_geral FROM academia.professores_da_area('geral');
SELECT count(*) AS no_null FROM academia.professores_da_area(NULL);

\echo ''
\echo '=== 4. A VEZ, DENTRO DA AREA ==='
\echo '--- ninguem recebeu ainda: vence quem entrou antes no pool (Ana) ---'
SELECT p.full_name AS vez_financeiro
  FROM shared.profiles p WHERE p.id = academia.professor_da_vez('financeiro');
SELECT p.full_name AS vez_marketing
  FROM shared.profiles p WHERE p.id = academia.professor_da_vez('marketing');

\echo '--- depois de Ana receber uma devolutiva, a vez do FINANCEIRO passa a Diana ---'
BEGIN;
INSERT INTO academia.meetings
  (matricula_id, user_id, company_id, kind, title, consultant_user_id,
   session_date, start_time, end_time, scheduled_by, status, area_dor)
SELECT m.id, m.user_id, m.company_id, 'devolutiva', 'Devolutiva — teste',
       'ad000000-0000-0000-0000-000000000002',
       current_date + 7, '09:00', '10:00', m.user_id, 'completed', 'financeiro'
  FROM academia.matriculas m;
SELECT p.full_name AS vez_financeiro_depois
  FROM shared.profiles p WHERE p.id = academia.professor_da_vez('financeiro');

-- A carga é UMA SÓ: quem recebeu por uma área vai para o fim da fila da outra
-- também. Contar por área daria a quem cobre duas o dobro de reuniões.
\echo '--- e a vez do POOL INTEIRO tambem anda (a carga e uma so) ---'
SELECT p.full_name AS vez_sem_area
  FROM shared.profiles p WHERE p.id = academia.professor_da_vez();

\echo '--- reuniao CANCELADA nao gasta a vez ---'
UPDATE academia.meetings SET status = 'cancelled';
SELECT p.full_name AS vez_financeiro_apos_cancelar
  FROM shared.profiles p WHERE p.id = academia.professor_da_vez('financeiro');
ROLLBACK;

\echo ''
\echo '=== 5. PAINEL DO ADMIN: a fila por area, e a dor descoberta ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"ad000000-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT v.area, v.professores, p.full_name AS proximo
  FROM academia.proxima_vez_por_area() v
  LEFT JOIN shared.profiles p ON p.id = v.proximo_user_id
 ORDER BY v.area;
ROLLBACK;

\echo '--- o ALUNO nao ve o quadro de quem atende ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"ad000000-0000-0000-0000-000000000006","role":"authenticated"}';
SELECT count(*) AS aluno_ve_o_painel FROM academia.proxima_vez_por_area();
SELECT count(*) AS aluno_ve_o_mapa FROM academia.especialidade_da_area;
ROLLBACK;

\echo '--- e o admin ve ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"ad000000-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT count(*) AS admin_ve_o_mapa FROM academia.especialidade_da_area;
ROLLBACK;

\echo ''
\echo '=== 6. PROFESSOR SEM GOOGLE CALENDAR sai da fila da area ==='
BEGIN;
UPDATE public.staff_profiles SET google_calendar_connected = false
 WHERE id IN ('ad000000-0000-0000-0000-000000000002','ad000000-0000-0000-0000-000000000005');
SELECT count(*) AS financeiro_elegivel FROM academia.professores_da_area('financeiro');
SELECT academia.professor_da_vez('financeiro') IS NULL AS financeiro_travado;
ROLLBACK;
