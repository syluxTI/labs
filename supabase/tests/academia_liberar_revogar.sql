-- Liberar e revogar a Academia pela aba "Liberar acesso" do Hub.
--
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres < supabase/tests/academia_liberar_revogar.sql
--
-- Re-executável. NÃO rode contra produção.
--
-- A regressão que motivou a migração 20260812210000: revogar marcava o
-- entitlement como 'revoked' e o aluno CONTINUAVA entrando, porque o papel
-- 'client' em user_roles_v2 sobrevivia e `academia.has_access()` aceitava a
-- existência de qualquer papel do produto.

\set ON_ERROR_STOP on
\set QUIET on

BEGIN;
DELETE FROM academia.atividade_log;
DELETE FROM academia.matriculas;
DELETE FROM shared.company_entitlements WHERE product='academia';
DELETE FROM shared.user_roles_v2 WHERE product='academia';

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
VALUES
  ('f0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin.lib@test.local','',now(),now()),
  ('f0000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cs.lib@test.local','',now(),now()),
  ('f0000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','socio1.lib@test.local','',now(),now()),
  ('f0000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','socio2.lib@test.local','',now(),now()),
  ('f0000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','adminacad.lib@test.local','',now(),now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.profiles (id, email, full_name) VALUES
  ('f0000000-0000-0000-0000-000000000001','admin.lib@test.local','Admin'),
  ('f0000000-0000-0000-0000-000000000002','cs.lib@test.local','CS'),
  ('f0000000-0000-0000-0000-000000000003','socio1.lib@test.local','Sócio Um'),
  ('f0000000-0000-0000-0000-000000000004','socio2.lib@test.local','Sócio Dois'),
  ('f0000000-0000-0000-0000-000000000005','adminacad.lib@test.local','Admin da Academia')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.companies (id, name) VALUES ('a1000000-0000-0000-0000-000000000001','Empresa Liberar')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.users_companies (company_id, user_id) VALUES
  ('a1000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000003'),
  ('a1000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000004')
ON CONFLICT DO NOTHING;
INSERT INTO shared.user_roles_v2 (user_id, product, role) VALUES
  ('f0000000-0000-0000-0000-000000000001','vanguard','admin'),
  ('f0000000-0000-0000-0000-000000000002','vanguard','cs'),
  -- Admin DO PRODUTO, sem entitlement: não pode perder o papel quando a
  -- empresa de outra pessoa é revogada.
  ('f0000000-0000-0000-0000-000000000005','academia','admin')
ON CONFLICT DO NOTHING;
COMMIT;

\set QUIET off

\echo ''
\echo '=== 1. O CS libera (é o caso do pedido: CS e admin liberam) ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"f0000000-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT public.grant_company_product('a1000000-0000-0000-0000-000000000001','academia');
COMMIT;

\echo '--- os DOIS sócios ganham papel, matrícula e acesso ---'
SELECT p.full_name,
       (SELECT r.role::text FROM shared.user_roles_v2 r WHERE r.user_id=p.id AND r.product='academia') AS papel,
       (SELECT m.status::text FROM academia.matriculas m WHERE m.user_id=p.id) AS matricula,
       academia.has_access(p.id) AS acesso
  FROM shared.profiles p
 WHERE p.email IN ('socio1.lib@test.local','socio2.lib@test.local')
 ORDER BY p.email;

\echo ''
\echo '=== 2. REGRESSÃO: revogar corta o acesso de verdade ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"f0000000-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT public.revoke_company_product('a1000000-0000-0000-0000-000000000001','academia');
COMMIT;

\echo '--- esperado: entitlement revoked, papel sumiu, matrícula cancelada, acesso FALSE ---'
SELECT (SELECT ce.status::text FROM shared.company_entitlements ce
         WHERE ce.company_id='a1000000-0000-0000-0000-000000000001' AND ce.product='academia') AS entitlement;
SELECT p.full_name,
       (SELECT r.role::text FROM shared.user_roles_v2 r WHERE r.user_id=p.id AND r.product='academia') AS papel,
       (SELECT m.status::text FROM academia.matriculas m WHERE m.user_id=p.id) AS matricula,
       academia.has_access(p.id) AS acesso
  FROM shared.profiles p
 WHERE p.email IN ('socio1.lib@test.local','socio2.lib@test.local')
 ORDER BY p.email;

\echo ''
\echo '=== 3. O histórico do aluno SOBREVIVE à revogação ==='
\echo '--- a matrícula é cancelada, não apagada (atividade_log referencia com RESTRICT) ---'
SELECT count(*) AS matriculas_preservadas FROM academia.matriculas;

\echo ''
\echo '=== 4. Admin DA ACADEMIA não perde o papel quando revogam outra empresa ==='
SELECT (SELECT r.role::text FROM shared.user_roles_v2 r
         WHERE r.user_id='f0000000-0000-0000-0000-000000000005' AND r.product='academia') AS papel_do_admin,
       academia.has_access('f0000000-0000-0000-0000-000000000005') AS admin_ainda_entra;

\echo ''
\echo '=== 5. Reliberar reaproveita a matrícula e devolve o acesso ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"f0000000-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT public.grant_company_product('a1000000-0000-0000-0000-000000000001','academia');
COMMIT;
SELECT count(*) AS matriculas_total,
       count(*) FILTER (WHERE status='ativa') AS ativas
  FROM academia.matriculas;
SELECT academia.has_access('f0000000-0000-0000-0000-000000000003') AS socio1_voltou;

\echo ''
\echo '=== 6. Quem não é admin nem CS não libera ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"f0000000-0000-0000-0000-000000000003","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT public.grant_company_product('a1000000-0000-0000-0000-000000000001','academia');
SELECT public.revoke_company_product('a1000000-0000-0000-0000-000000000001','academia');
\set ON_ERROR_STOP on
ROLLBACK;
