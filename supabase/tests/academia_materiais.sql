-- Materiais da Academia: RLS da tabela + a trava de Storage que faltava.
--
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres < supabase/tests/academia_materiais.sql
--
-- Re-executável. NÃO rode contra produção.
--
-- Cobre só a RLS da TABELA e as RPCs de admin. A trava do BUCKET (a falha que
-- motivou a migração 20260812190000) está em `academia_materiais_storage.sh`:
-- `storage.objects` tem trigger que proíbe DML direto ("Use the Storage API
-- instead"), então testá-la aqui seria impossível — e testar pela API é o que
-- reproduz o vazamento de verdade.

\set ON_ERROR_STOP on
\set QUIET on

BEGIN;
DELETE FROM academia.materiais;
DELETE FROM academia.aulas;
DELETE FROM academia.modulos;
DELETE FROM academia.matriculas;
DELETE FROM shared.company_entitlements WHERE product='academia';
DELETE FROM shared.user_roles_v2 WHERE product='academia';

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
VALUES
  ('aaaaaaaa-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin.mat@test.local','',now(),now()),
  ('aaaaaaaa-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno.mat@test.local','',now(),now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.profiles (id, email, full_name) VALUES
  ('aaaaaaaa-0000-0000-0000-0000000000a1','admin.mat@test.local','Admin'),
  ('aaaaaaaa-0000-0000-0000-0000000000a2','aluno.mat@test.local','Aluno')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.companies (id, name) VALUES ('bbbbbbbb-0000-0000-0000-0000000000b1','Empresa Mat')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.users_companies (company_id, user_id)
VALUES ('bbbbbbbb-0000-0000-0000-0000000000b1','aaaaaaaa-0000-0000-0000-0000000000a2')
ON CONFLICT DO NOTHING;
INSERT INTO shared.user_roles_v2 (user_id, product, role)
VALUES ('aaaaaaaa-0000-0000-0000-0000000000a1','vanguard','admin')
ON CONFLICT DO NOTHING;
COMMIT;

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-0000000000a1","role":"authenticated"}';
SELECT public.grant_company_product('bbbbbbbb-0000-0000-0000-0000000000b1','academia');
COMMIT;

INSERT INTO academia.modulos (id, title, sort_order, is_published)
VALUES ('11111111-0000-0000-0000-000000000001','Módulo 1',0,true);

-- Três materiais no mesmo módulo: um visível, um despublicado, um gabarito.
INSERT INTO academia.materiais (id, modulo_id, kind, title, file_path, file_name, is_published, sort_order)
VALUES
 ('22222222-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000001','pratico','Planilha de caixa','mod1/planilha.pdf','planilha.pdf',true,0),
 ('22222222-0000-0000-0000-000000000002','11111111-0000-0000-0000-000000000001','livro','Livro (rascunho)','mod1/livro.pdf','livro.pdf',false,1),
 ('22222222-0000-0000-0000-000000000003','11111111-0000-0000-0000-000000000001','gabarito','Gabarito da prova','mod1/gabarito.pdf','gabarito.pdf',true,2);

\set QUIET off

\echo ''
\echo '=== 1. TABELA: o que o aluno enxerga ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-0000000000a2","role":"authenticated"}';
\echo '--- esperado: SÓ a planilha (o livro está despublicado, o gabarito é gabarito) ---'
SELECT title, kind FROM academia.materiais ORDER BY sort_order;
COMMIT;

\echo ''
\echo '=== 2. TABELA: o admin enxerga tudo ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-0000000000a1","role":"authenticated"}';
SELECT title, kind, is_published FROM academia.materiais ORDER BY sort_order;
COMMIT;

\echo ''
\echo '=== 3. ALUNO não matriculado não vê nada ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-0000000000ff","role":"authenticated"}';
SELECT count(*) AS materiais_visiveis FROM academia.materiais;
COMMIT;

\echo ''
\echo '=== 4. RPCs de admin: aluno não pode ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-0000000000a2","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.admin_reorder_materiais(ARRAY['22222222-0000-0000-0000-000000000001']::uuid[]);
SELECT academia.admin_delete_material('22222222-0000-0000-0000-000000000001');
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 5. Admin reordena e exclui ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-0000000000a1","role":"authenticated"}';
SELECT academia.admin_reorder_materiais(ARRAY[
  '22222222-0000-0000-0000-000000000003',
  '22222222-0000-0000-0000-000000000001',
  '22222222-0000-0000-0000-000000000002']::uuid[]);
SELECT title, sort_order FROM academia.materiais ORDER BY sort_order;
\echo '--- excluir devolve o caminho, para o cliente apagar o arquivo ---'
SELECT academia.admin_delete_material('22222222-0000-0000-0000-000000000002') AS caminho_removido;
\echo '--- excluir de novo falha ---'
\set ON_ERROR_STOP off
SELECT academia.admin_delete_material('22222222-0000-0000-0000-000000000002');
\set ON_ERROR_STOP on
COMMIT;
