-- Acompanhamento do aluno pelo staff (CS) — migração 20260812200000.
--
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres < supabase/tests/academia_acompanhamento.sql
--
-- Re-executável. NÃO rode contra produção.
--
-- O que precisa ficar travado: o CS LÊ a trajetória de qualquer aluno, mas não
-- ESCREVE nada; e um aluno continua sem enxergar a trajetória do outro (que é a
-- regressão perigosa de mexer nessas policies).

\set ON_ERROR_STOP on
\set QUIET on

BEGIN;
DELETE FROM academia.atividade_log;
DELETE FROM academia.aula_completions;
DELETE FROM academia.tentativas;
DELETE FROM academia.diagnostico_sessoes;
DELETE FROM academia.matriculas;
DELETE FROM academia.aulas;
DELETE FROM academia.modulos;
DELETE FROM shared.company_entitlements WHERE product='academia';
DELETE FROM shared.user_roles_v2 WHERE product='academia';

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
VALUES
  ('a0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin.ac@test.local','',now(),now()),
  ('a0000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cs.ac@test.local','',now(),now()),
  ('a0000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno1.ac@test.local','',now(),now()),
  ('a0000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno2.ac@test.local','',now(),now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.profiles (id, email, full_name) VALUES
  ('a0000000-0000-0000-0000-000000000001','admin.ac@test.local','Admin'),
  ('a0000000-0000-0000-0000-000000000002','cs.ac@test.local','CS Fulano'),
  ('a0000000-0000-0000-0000-000000000003','aluno1.ac@test.local','Aluno Um'),
  ('a0000000-0000-0000-0000-000000000004','aluno2.ac@test.local','Aluno Dois')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.companies (id, name) VALUES
  ('b0000000-0000-0000-0000-000000000001','Empresa Um'),
  ('b0000000-0000-0000-0000-000000000002','Empresa Dois')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000003'),
  ('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000004')
ON CONFLICT DO NOTHING;
INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('a0000000-0000-0000-0000-000000000001','vanguard','admin'),
  -- CS de OUTRO produto: is_internal_staff é global (qualquer papel != client).
  ('a0000000-0000-0000-0000-000000000002','core','cs')
ON CONFLICT DO NOTHING;
COMMIT;

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT public.grant_company_product('b0000000-0000-0000-0000-000000000001','academia');
SELECT public.grant_company_product('b0000000-0000-0000-0000-000000000002','academia');
COMMIT;

-- Conteúdo e um pouco de trajetória para o aluno 1.
INSERT INTO academia.modulos (id,title,sort_order,is_published)
VALUES ('c0000000-0000-0000-0000-000000000001','Módulo 1',0,true);
INSERT INTO academia.aulas (id,modulo_id,title,panda_video_url,sort_order,is_published) VALUES
 ('d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','Aula 1','https://p/embed/?v=1',0,true),
 ('d0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000001','Aula 2','https://p/embed/?v=2',1,true);

INSERT INTO academia.aula_completions (aula_id, matricula_id, user_id, company_id)
SELECT 'd0000000-0000-0000-0000-000000000001', m.id, m.user_id, m.company_id
  FROM academia.matriculas m WHERE m.user_id='a0000000-0000-0000-0000-000000000003';

INSERT INTO academia.atividade_log (matricula_id, user_id, company_id, event_type)
SELECT m.id, m.user_id, m.company_id, 'aula_concluida'
  FROM academia.matriculas m WHERE m.user_id='a0000000-0000-0000-0000-000000000003';

\set QUIET off

\echo ''
\echo '=== 1. CS lê a trajetória de todos os alunos ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT count(*) AS matriculas_visiveis FROM academia.matriculas;
SELECT count(*) AS eventos_visiveis FROM academia.atividade_log;
SELECT count(*) AS conclusoes_visiveis FROM academia.aula_completions;
COMMIT;

\echo ''
\echo '=== 2. CS lista os alunos pela RPC ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT nome, empresa, etapa, aulas_concluidas, total_aulas,
       ultima_atividade IS NOT NULL AS tem_atividade
  FROM academia.staff_listar_alunos() ORDER BY nome;
COMMIT;

\echo ''
\echo '=== 3. REGRESSÃO: aluno NÃO enxerga a trajetória de outro aluno ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a0000000-0000-0000-0000-000000000004","role":"authenticated"}';
\echo '--- esperado: 0 eventos e 0 conclusões (são todos do aluno 1) ---'
SELECT count(*) AS eventos_do_outro FROM academia.atividade_log;
SELECT count(*) AS conclusoes_do_outro FROM academia.aula_completions;
\echo '--- matrículas: só a dele (a policy de sócios da mesma empresa continua valendo) ---'
SELECT count(*) AS matriculas_visiveis FROM academia.matriculas;
COMMIT;

\echo ''
\echo '=== 4. Aluno não pode chamar a RPC de staff ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT * FROM academia.staff_listar_alunos();
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 5. CS LÊ mas não ESCREVE ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated"}';
\echo '--- trocar a etapa do aluno é ação de admin ---'
\set ON_ERROR_STOP off
UPDATE academia.matriculas SET etapa='trilha';
\echo '--- (0 linhas = a policy de UPDATE barrou) ---'
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 6. Quem não é staff nem aluno não vê nada ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000000ee","role":"authenticated"}';
SELECT count(*) AS matriculas FROM academia.matriculas;
SELECT count(*) AS eventos FROM academia.atividade_log;
COMMIT;
