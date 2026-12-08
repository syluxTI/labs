-- Suporte com porta própria e carteira de CS — migração 20260914120000.
--
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres < supabase/tests/academia_suporte_carteira.sql
--
-- Re-executável. NÃO rode contra produção.
--
-- O que precisa ficar travado: o suporte abre para o aluno recém-matriculado;
-- o rodízio distribui os alunos de um MESMO grant entre os CS; e a conversa de
-- um aluno é lida e respondida só pelo CS dele e pelos admins — outro CS e o
-- resto do staff ficam de fora (a regressão perigosa de mexer nessas policies).

\set ON_ERROR_STOP on
\set QUIET on

BEGIN;
DELETE FROM academia.mensagem_leituras;
DELETE FROM academia.mensagens;
DELETE FROM academia.atividade_log;
DELETE FROM academia.matriculas;
DELETE FROM academia.cs_pool;
DELETE FROM shared.company_entitlements WHERE product='academia';
DELETE FROM shared.user_roles_v2 WHERE product='academia';

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
VALUES
  ('a1000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin.sc@test.local','',now(),now()),
  ('a1000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cs1.sc@test.local','',now(),now()),
  ('a1000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cs2.sc@test.local','',now(),now()),
  ('a1000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','prof.sc@test.local','',now(),now()),
  ('a1000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno1.sc@test.local','',now(),now()),
  ('a1000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno2.sc@test.local','',now(),now()),
  ('a1000000-0000-0000-0000-000000000007','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno3.sc@test.local','',now(),now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.profiles (id, email, full_name) VALUES
  ('a1000000-0000-0000-0000-000000000001','admin.sc@test.local','Admin'),
  ('a1000000-0000-0000-0000-000000000002','cs1.sc@test.local','CS Um'),
  ('a1000000-0000-0000-0000-000000000003','cs2.sc@test.local','CS Dois'),
  ('a1000000-0000-0000-0000-000000000004','prof.sc@test.local','Professor'),
  ('a1000000-0000-0000-0000-000000000005','aluno1.sc@test.local','Aluno Um'),
  ('a1000000-0000-0000-0000-000000000006','aluno2.sc@test.local','Aluno Dois'),
  ('a1000000-0000-0000-0000-000000000007','aluno3.sc@test.local','Aluno Tres')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.companies (id, name) VALUES
  ('b1000000-0000-0000-0000-000000000001','Empresa Carteira')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000005'),
  ('b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000006'),
  ('b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000007')
ON CONFLICT DO NOTHING;
INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('a1000000-0000-0000-0000-000000000001','vanguard','admin'),
  -- Todos staff interno (is_internal_staff é global); só a carteira os separa.
  ('a1000000-0000-0000-0000-000000000002','core','cs'),
  ('a1000000-0000-0000-0000-000000000003','core','cs'),
  ('a1000000-0000-0000-0000-000000000004','core','cs')
ON CONFLICT DO NOTHING;

-- O professor está no pool, mas como professor: não pode entrar no rodízio.
INSERT INTO academia.cs_pool (user_id, papel, added_at) VALUES
  ('a1000000-0000-0000-0000-000000000002','cs',        now() - interval '2 hours'),
  ('a1000000-0000-0000-0000-000000000003','cs',        now() - interval '1 hour'),
  ('a1000000-0000-0000-0000-000000000004','professor', now() - interval '3 hours');
COMMIT;

-- Um grant só, três sócios: o rodízio precisa distribuir DENTRO do comando.
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT public.grant_company_product('b1000000-0000-0000-0000-000000000001','academia');
COMMIT;

\set QUIET off

\echo ''
\echo '=== 1. RODIZIO: 3 alunos de um grant -> CS Um 2, CS Dois 1, Professor 0 ==='
SELECT p.full_name AS cs, count(*) AS alunos
  FROM academia.matriculas m
  LEFT JOIN shared.profiles p ON p.id = m.cs_user_id
 GROUP BY 1 ORDER BY 1;

SELECT m.id AS mat1, m.cs_user_id AS cs_do_aluno1
  FROM academia.matriculas m
 WHERE m.user_id = 'a1000000-0000-0000-0000-000000000005' \gset

-- O "outro" CS: quem NÃO atende o aluno 1.
SELECT CASE WHEN :'cs_do_aluno1' = 'a1000000-0000-0000-0000-000000000002'
            THEN 'a1000000-0000-0000-0000-000000000003'
            ELSE 'a1000000-0000-0000-0000-000000000002' END AS outro_cs \gset

\echo ''
\echo '=== 2. SUPORTE ABERTO para quem acabou de entrar (sem trilha) ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a1000000-0000-0000-0000-000000000005","role":"authenticated"}';
SELECT 'suporte' = ANY(abas) AS suporte_aberto, 'trilha' = ANY(abas) AS trilha_aberta
  FROM academia.minha_jornada();
SELECT nome AS meu_cs FROM academia.meu_cs();
INSERT INTO academia.mensagens (matricula_id, sender_id, sender_type, content)
VALUES (:'mat1', 'a1000000-0000-0000-0000-000000000005', 'aluno', 'Travei no vídeo 2');
COMMIT;

\echo ''
\echo '=== 3. LEITURA: CS do aluno 1, admin -> 1 | outro CS, professor -> 0 ==='
BEGIN;
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'cs_do_aluno1', 'role', 'authenticated')::text, true);
SELECT count(*) AS cs_do_aluno_ve FROM academia.mensagens;
SELECT count(*) AS cs_do_aluno_lista, max(cs_nome) AS cs_nome FROM academia.staff_listar_conversas();
ROLLBACK;

BEGIN;
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'outro_cs', 'role', 'authenticated')::text, true);
SELECT count(*) AS outro_cs_ve FROM academia.mensagens;
SELECT count(*) AS outro_cs_lista FROM academia.staff_listar_conversas();
SELECT count(*) AS outro_cs_badge FROM academia.minhas_conversas_nao_lidas();
ROLLBACK;

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a1000000-0000-0000-0000-000000000004","role":"authenticated"}';
SELECT count(*) AS professor_ve FROM academia.mensagens;
ROLLBACK;

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT count(*) AS admin_ve FROM academia.mensagens;
SELECT count(*) AS admin_lista FROM academia.staff_listar_conversas();
ROLLBACK;

\echo ''
\echo '=== 4. OUTRO CS respondendo deve FALHAR (RLS) ==='
BEGIN;
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'outro_cs', 'role', 'authenticated')::text, true);
\set ON_ERROR_STOP off
INSERT INTO academia.mensagens (matricula_id, sender_id, sender_type, content)
VALUES (:'mat1', :'outro_cs', 'staff', 'Posso ajudar?');
\set ON_ERROR_STOP on
ROLLBACK;

\echo '--- outro CS marcando como lida nao grava nada ---'
BEGIN;
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'outro_cs', 'role', 'authenticated')::text, true);
SELECT academia.marcar_conversa_lida(:'mat1');
COMMIT;
SELECT count(*) AS leituras_do_outro_cs FROM academia.mensagem_leituras WHERE user_id = :'outro_cs';

\echo ''
\echo '=== 5. CS do aluno responde: OK, e o aluno ve a resposta ==='
BEGIN;
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'cs_do_aluno1', 'role', 'authenticated')::text, true);
INSERT INTO academia.mensagens (matricula_id, sender_id, sender_type, content)
VALUES (:'mat1', :'cs_do_aluno1', 'staff', 'Oi! Vamos resolver.');
COMMIT;

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a1000000-0000-0000-0000-000000000005","role":"authenticated"}';
SELECT count(*) AS aluno_ve FROM academia.mensagens;
SELECT academia.minhas_mensagens_nao_lidas() AS aluno_nao_lidas;
ROLLBACK;

\echo ''
\echo '=== 6. REATIVACAO mantem o CS (revoga e libera de novo) ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT public.revoke_company_product('b1000000-0000-0000-0000-000000000001','academia');
SELECT public.grant_company_product('b1000000-0000-0000-0000-000000000001','academia');
COMMIT;
SELECT status, cs_user_id = :'cs_do_aluno1' AS mesmo_cs
  FROM academia.matriculas WHERE id = :'mat1';
