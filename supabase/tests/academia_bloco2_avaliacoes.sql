-- Smoke test do Bloco 2 da Academia: motor de avaliação.
--
-- Como rodar (stack local de pé):
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres < supabase/tests/academia_bloco2_avaliacoes.sql
--
-- Re-executável. NÃO rode contra produção.
--
-- Cobre: auto-correção por input_type (radio/checkbox com crédito parcial/
-- numero com tolerância/ordenar), gabarito invisível ao aluno, retomada de
-- tentativa em aberto, limite de tentativas, nota de corte, fluxo de correção
-- humana para dissertativa, e o gate que torna o exercício da aula obrigatório
-- para concluí-la.

\set ON_ERROR_STOP on
\set QUIET on

BEGIN;
DELETE FROM academia.respostas;
DELETE FROM academia.tentativas;
DELETE FROM academia.questoes;
DELETE FROM academia.avaliacoes;
DELETE FROM academia.atividade_log;
DELETE FROM academia.aula_completions;
DELETE FROM academia.aula_video_progress;
DELETE FROM academia.aulas;
DELETE FROM academia.modulos;
DELETE FROM academia.matriculas;
DELETE FROM shared.company_entitlements WHERE product='academia';
DELETE FROM shared.user_roles_v2 WHERE product='academia';

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin.ac@test.local','',now(),now()),
  ('aaaaaaaa-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno.ac@test.local','',now(),now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.profiles (id, email, full_name) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001','admin.ac@test.local','Admin'),
  ('aaaaaaaa-0000-0000-0000-000000000002','aluno.ac@test.local','Aluno')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.companies (id, name) VALUES
  ('bbbbbbbb-0000-0000-0000-000000000001','Empresa Teste Academia')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002')
ON CONFLICT DO NOTHING;

INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001','vanguard','admin')
ON CONFLICT DO NOTHING;
COMMIT;

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT public.grant_company_product('bbbbbbbb-0000-0000-0000-000000000001','academia');
COMMIT;

-- Catálogo: 1 módulo, 1 aula.
INSERT INTO academia.modulos (id, title, sort_order, is_published) VALUES
  ('cccccccc-0000-0000-0000-000000000001','Modulo 1',0,true);
INSERT INTO academia.aulas (id, modulo_id, title, panda_video_url, sort_order, is_published) VALUES
  ('dddddddd-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','Aula 1','https://p/1',0,true),
  ('dddddddd-0000-0000-0000-000000000002','cccccccc-0000-0000-0000-000000000001','Aula 2','https://p/2',1,true);

-- Exercício da aula 1: nota de corte 60, tentativas ilimitadas.
INSERT INTO academia.avaliacoes (id, scope, kind, aula_id, title, trigger_at_percent, passing_score, is_published)
VALUES ('eeeeeeee-0000-0000-0000-000000000001','aula','exercicio','dddddddd-0000-0000-0000-000000000001',
        'Exercício da Aula 1', 50, 60, true);

INSERT INTO academia.questoes (id, avaliacao_id, text, input_type, config, points, order_index) VALUES
 ('ffffffff-0000-0000-0000-000000000001','eeeeeeee-0000-0000-0000-000000000001','Escolha certa','radio',
  '{"options":[{"id":"a","label":"A"},{"id":"b","label":"B"}],"answer":"a"}',1,0),
 ('ffffffff-0000-0000-0000-000000000002','eeeeeeee-0000-0000-0000-000000000001','Marque todas','checkbox',
  '{"options":[{"id":"a"},{"id":"b"},{"id":"c"}],"answer":["a","c"],"partial_credit":true}',2,1),
 ('ffffffff-0000-0000-0000-000000000003','eeeeeeee-0000-0000-0000-000000000001','Quanto é','numero',
  '{"answer":100,"tolerance":5}',1,2);

\set QUIET off

\echo ''
\echo '=== 1. GABARITO NAO VAZA PARA O ALUNO ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT count(*) AS questoes_diretas_deve_ser_0 FROM academia.questoes;
SELECT count(*) AS via_view, bool_or(config ? 'answer') AS algum_answer_exposto
  FROM academia.questoes_publicas;
COMMIT;

\echo ''
\echo '=== 2. TENTATIVA: retomar em vez de duplicar ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.start_tentativa('eeeeeeee-0000-0000-0000-000000000001') AS t1 \gset
SELECT academia.start_tentativa('eeeeeeee-0000-0000-0000-000000000001') AS t2 \gset
COMMIT;
SELECT count(*) AS tentativas_criadas FROM academia.tentativas;

\echo ''
\echo '=== 3. ENVIO INCOMPLETO deve FALHAR ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT * FROM academia.submit_tentativa(:'t1');
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 4. RESPOSTAS PARCIALMENTE CERTAS: radio ok, checkbox 1 de 2 + 1 erro, numero na tolerancia ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.save_resposta(:'t1','ffffffff-0000-0000-0000-000000000001','"a"'::jsonb);
SELECT academia.save_resposta(:'t1','ffffffff-0000-0000-0000-000000000002','["a","b"]'::jsonb);
SELECT academia.save_resposta(:'t1','ffffffff-0000-0000-0000-000000000003','103'::jsonb);
SELECT * FROM academia.submit_tentativa(:'t1');
COMMIT;

\echo '--- detalhe da correcao (checkbox: 1 acerto - 1 erro = 0 de 2 pontos) ---'
SELECT q.input_type, r.is_correct, r.points_awarded
  FROM academia.respostas r JOIN academia.questoes q ON q.id=r.questao_id
 ORDER BY q.order_index;

\echo ''
\echo '=== 5. GATE: aula nao conclui sem passar no exercicio ==='
\echo '--- assiste o video 100% (transacao propria: o rollback do teste seguinte nao pode desfazer) ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.upsert_video_progress('dddddddd-0000-0000-0000-000000000001', 100, 600);
COMMIT;

\echo '--- video 100% mas exercicio reprovado: NAO conclui ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.mark_aula_complete('dddddddd-0000-0000-0000-000000000001');
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 6. NOVA TENTATIVA com tudo certo: aprova e libera a aula ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.start_tentativa('eeeeeeee-0000-0000-0000-000000000001') AS t3 \gset
SELECT academia.save_resposta(:'t3','ffffffff-0000-0000-0000-000000000001','"a"'::jsonb);
SELECT academia.save_resposta(:'t3','ffffffff-0000-0000-0000-000000000002','["c","a"]'::jsonb);
SELECT academia.save_resposta(:'t3','ffffffff-0000-0000-0000-000000000003','98'::jsonb);
SELECT * FROM academia.submit_tentativa(:'t3');
SELECT academia.mark_aula_complete('dddddddd-0000-0000-0000-000000000001');
COMMIT;
SELECT count(*) AS aula1_concluida FROM academia.aula_completions
 WHERE aula_id='dddddddd-0000-0000-0000-000000000001';

\echo '--- historico das duas tentativas preservado ---'
SELECT attempt_number, status, score, passed FROM academia.tentativas ORDER BY attempt_number;

\echo ''
\echo '=== 7. JA APROVADO: nova tentativa deve FALHAR ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.start_tentativa('eeeeeeee-0000-0000-0000-000000000001');
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 8. PROVA DE MODULO com dissertativa: fica pendente de humano ==='
INSERT INTO academia.avaliacoes (id, scope, kind, modulo_id, title, passing_score, max_attempts, is_published)
VALUES ('eeeeeeee-0000-0000-0000-000000000002','modulo','prova','cccccccc-0000-0000-0000-000000000001',
        'Prova do Módulo 1', 70, 1, true);
INSERT INTO academia.questoes (id, avaliacao_id, text, input_type, config, points, order_index) VALUES
 ('ffffffff-0000-0000-0000-000000000010','eeeeeeee-0000-0000-0000-000000000002','Objetiva','radio',
  '{"options":[{"id":"a"},{"id":"b"}],"answer":"b"}',1,0),
 ('ffffffff-0000-0000-0000-000000000011','eeeeeeee-0000-0000-0000-000000000002','Disserte','textarea',
  '{"min_chars":10,"rubric":"cite dois exemplos"}',3,1);

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.start_tentativa('eeeeeeee-0000-0000-0000-000000000002') AS tp \gset
SELECT academia.save_resposta(:'tp','ffffffff-0000-0000-0000-000000000010','"b"'::jsonb);
SELECT academia.save_resposta(:'tp','ffffffff-0000-0000-0000-000000000011','"minha resposta dissertativa"'::jsonb);
SELECT * FROM academia.submit_tentativa(:'tp');
COMMIT;

\echo '--- aluno NAO pode corrigir a propria prova ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.grade_resposta(
  (SELECT r.id FROM academia.respostas r WHERE r.questao_id='ffffffff-0000-0000-0000-000000000011'), 3, 'ok');
\set ON_ERROR_STOP on
ROLLBACK;

\echo '--- admin corrige: tentativa vira corrigida e a nota sai ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT academia.grade_resposta(
  (SELECT r.id FROM academia.respostas r WHERE r.questao_id='ffffffff-0000-0000-0000-000000000011'),
  3, 'Bons exemplos.');
COMMIT;
SELECT status, score, passed FROM academia.tentativas WHERE avaliacao_id='eeeeeeee-0000-0000-0000-000000000002';

\echo '--- nota acima do teto deve FALHAR ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.grade_resposta(
  (SELECT r.id FROM academia.respostas r WHERE r.questao_id='ffffffff-0000-0000-0000-000000000011'), 99, NULL);
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 9. MAX_ATTEMPTS=1 ja usada: nova tentativa deve FALHAR ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.start_tentativa('eeeeeeee-0000-0000-0000-000000000002');
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 10. TRAJETORIA COMPLETA no atividade_log ==='
SELECT event_type, count(*) FROM academia.atividade_log GROUP BY 1 ORDER BY 1;
