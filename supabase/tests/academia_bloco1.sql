-- Smoke test do Bloco 1 da Academia do Gestor (schema `academia`).
--
-- Como rodar (stack local de pé — `npm run supabase:start`):
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres < supabase/tests/academia_bloco1.sql
--
-- Re-executável: começa apagando os dados de `academia` e os fixtures.
-- NÃO rode contra produção.
--
-- Cobre: grant do produto (entitlement + role + matrícula), RLS do aluno,
-- bloqueio sequencial no servidor, progresso monotônico, gate de admin nas
-- RPCs, reordenação (incluindo troca de posições no mesmo statement),
-- move_aula entre módulos e exclusão segura (arquivar vs apagar).
--
-- Duas regressões que este teste já pegou e que devem continuar cobertas:
--   1. reordenar DEPOIS de arquivar — a linha arquivada não pode disputar
--      sort_order com as ativas (por isso a unique é índice parcial);
--   2. renumeração em duas fases precisa ser DOIS statements — uma CTE que
--      modifica dados deixaria linhas presas no valor negativo de parking.

\set ON_ERROR_STOP on
\set QUIET on

-- ============================================================
-- Fixtures
-- ============================================================
BEGIN;

-- Limpeza para o script ser re-executável (ordem inversa das FKs).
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
  ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin.academia@test.local', '', now(), now()),
  ('aaaaaaaa-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'aluno.academia@test.local', '', now(), now())
ON CONFLICT (id) DO NOTHING;

-- profiles é pré-requisito: o trigger handle_v2_staff_role_assigned cria
-- staff_profiles, que tem FK para profiles.
INSERT INTO shared.profiles (id, email, full_name)
VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admin.academia@test.local', 'Admin Teste'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'aluno.academia@test.local', 'Aluno Teste')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.companies (id, name)
VALUES ('bbbbbbbb-0000-0000-0000-000000000001', 'Empresa Teste Academia')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.users_companies (company_id, user_id)
VALUES ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002')
ON CONFLICT DO NOTHING;

-- admin precisa da role vanguard/admin: é o gate de grant_company_product
INSERT INTO shared.user_roles_v2 (user_id, product, role)
VALUES ('aaaaaaaa-0000-0000-0000-000000000001', 'vanguard', 'admin')
ON CONFLICT DO NOTHING;

COMMIT;

\set QUIET off

-- ============================================================
-- 1. grant_company_product como admin
-- ============================================================
\echo ''
\echo '=== 1. GRANT (como admin) ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT public.grant_company_product('bbbbbbbb-0000-0000-0000-000000000001', 'academia');
COMMIT;

SELECT product, status, plan_id FROM shared.company_entitlements
 WHERE company_id='bbbbbbbb-0000-0000-0000-000000000001' AND product='academia';
SELECT product, role FROM shared.user_roles_v2
 WHERE user_id='aaaaaaaa-0000-0000-0000-000000000002' AND product='academia';
SELECT status, company_id FROM academia.matriculas
 WHERE user_id='aaaaaaaa-0000-0000-0000-000000000002';

\echo '--- get_my_products do aluno (deve conter academia) ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT array_agg(p ORDER BY p) AS produtos FROM public.get_my_products() p;
COMMIT;

-- ============================================================
-- 2. Catálogo criado pelo admin
-- ============================================================
\echo ''
\echo '=== 2. CATALOGO (como admin, via RLS) ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

INSERT INTO academia.modulos (id, title, sort_order, is_published) VALUES
  ('cccccccc-0000-0000-0000-000000000001', 'Modulo 1 - Gestao', 0, true),
  ('cccccccc-0000-0000-0000-000000000002', 'Modulo 2 - Vendas', 1, true);

INSERT INTO academia.aulas (id, modulo_id, title, panda_video_url, sort_order, is_published) VALUES
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'Aula 1.1', 'https://player/1', 0, true),
  ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001', 'Aula 1.2', 'https://player/2', 1, true),
  ('dddddddd-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-000000000002', 'Aula 2.1', 'https://player/3', 0, true);
COMMIT;

\echo '--- ordem canonica (aulas_ordenadas) ---'
SELECT ordem_global, aula_id FROM academia.aulas_ordenadas ORDER BY ordem_global;

-- ============================================================
-- 3. RLS do aluno
-- ============================================================
\echo ''
\echo '=== 3. RLS DO ALUNO ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT count(*) AS modulos_visiveis FROM academia.modulos;
SELECT count(*) AS aulas_visiveis FROM academia.aulas;
SELECT count(*) AS questoes_visiveis_deve_ser_0 FROM academia.questoes;
COMMIT;

\echo '--- INSERT direto em aula_completions deve FALHAR (42501) ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
INSERT INTO academia.aula_completions (aula_id, matricula_id)
SELECT 'dddddddd-0000-0000-0000-000000000001', id FROM academia.matriculas
 WHERE user_id='aaaaaaaa-0000-0000-0000-000000000002';
\set ON_ERROR_STOP on
ROLLBACK;

-- ============================================================
-- 4. Bloqueio sequencial
-- ============================================================
\echo ''
\echo '=== 4. BLOQUEIO SEQUENCIAL ==='
\echo '--- concluir aula 2 direto deve FALHAR (bloqueada) ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.mark_aula_complete('dddddddd-0000-0000-0000-000000000002');
\set ON_ERROR_STOP on
ROLLBACK;

\echo '--- concluir aula 1 sem assistir deve FALHAR (progresso < 95%) ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.mark_aula_complete('dddddddd-0000-0000-0000-000000000001');
\set ON_ERROR_STOP on
ROLLBACK;

\echo '--- assistir aula 1 (100%) e concluir: deve PASSAR ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.upsert_video_progress('dddddddd-0000-0000-0000-000000000001', 100, 600);
SELECT academia.mark_aula_complete('dddddddd-0000-0000-0000-000000000001');
COMMIT;

\echo '--- progresso monotonico: voltar o video nao derruba o percentual ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.upsert_video_progress('dddddddd-0000-0000-0000-000000000001', 10, 60);
COMMIT;
SELECT percent_watched, reached_100 FROM academia.aula_video_progress
 WHERE aula_id='dddddddd-0000-0000-0000-000000000001';

\echo '--- agora aula 2 esta desbloqueada, aula 3 (outro modulo) NAO ---'
SELECT academia.is_aula_unlocked('dddddddd-0000-0000-0000-000000000002', (SELECT id FROM academia.matriculas WHERE user_id='aaaaaaaa-0000-0000-0000-000000000002')) AS aula2_liberada,
       academia.is_aula_unlocked('dddddddd-0000-0000-0000-000000000003', (SELECT id FROM academia.matriculas WHERE user_id='aaaaaaaa-0000-0000-0000-000000000002')) AS aula3_liberada;

\echo '--- trajetoria registrada no atividade_log ---'
SELECT event_type, ref_table FROM academia.atividade_log ORDER BY id;

-- ============================================================
-- 5. Reorder e exclusao segura (admin)
-- ============================================================
\echo ''
\echo '=== 5. REORDER (admin) ==='
\echo '--- reorder parcial deve FALHAR ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT * FROM academia.reorder_modulos(
  (SELECT disciplina_id FROM academia.modulos WHERE id = 'cccccccc-0000-0000-0000-000000000001'),
  ARRAY['cccccccc-0000-0000-0000-000000000001']::uuid[]);
\set ON_ERROR_STOP on
ROLLBACK;

\echo '--- inverter os 2 modulos: troca de posicao num unico UPDATE ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT * FROM academia.reorder_modulos(
  (SELECT disciplina_id FROM academia.modulos WHERE id = 'cccccccc-0000-0000-0000-000000000001'),
  ARRAY[
  'cccccccc-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000001']::uuid[]);
COMMIT;
SELECT title, sort_order FROM academia.modulos ORDER BY sort_order;

\echo '--- a ordem global do aluno seguiu a nova ordem ---'
SELECT o.ordem_global, a.title FROM academia.aulas_ordenadas o
  JOIN academia.aulas a ON a.id=o.aula_id ORDER BY o.ordem_global;

\echo '--- aluno NAO pode reordenar ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT * FROM academia.reorder_modulos(
  (SELECT disciplina_id FROM academia.modulos WHERE id = 'cccccccc-0000-0000-0000-000000000001'),
  ARRAY[
  'cccccccc-0000-0000-0000-000000000001',
  'cccccccc-0000-0000-0000-000000000002']::uuid[]);
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 6. EXCLUSAO SEGURA ==='
\echo '--- aula 1 tem progresso: deve ARQUIVAR, nao apagar ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT academia.admin_delete_aula('dddddddd-0000-0000-0000-000000000001') AS resultado;
COMMIT;
SELECT title, deleted_at IS NOT NULL AS arquivada FROM academia.aulas
 WHERE id='dddddddd-0000-0000-0000-000000000001';
SELECT count(*) AS completions_preservadas FROM academia.aula_completions;

\echo '--- REGRESSAO: reordenar apos arquivar (a linha arquivada nao pode colidir) ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT * FROM academia.reorder_aulas(
  'cccccccc-0000-0000-0000-000000000001',
  ARRAY['dddddddd-0000-0000-0000-000000000002']::uuid[]);
COMMIT;

\echo '--- aula arquivada some da ordem canonica do aluno ---'
SELECT o.ordem_global, a.title FROM academia.aulas_ordenadas o
  JOIN academia.aulas a ON a.id=o.aula_id ORDER BY o.ordem_global;

\echo ''
\echo '=== 7. MOVE_AULA entre modulos ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT * FROM academia.move_aula(
  'dddddddd-0000-0000-0000-000000000002',   -- Aula 1.2
  'cccccccc-0000-0000-0000-000000000002',   -- para o Modulo 2
  0);                                        -- na primeira posicao
COMMIT;
SELECT a.title, m.title AS modulo, a.sort_order
  FROM academia.aulas a JOIN academia.modulos m ON m.id=a.modulo_id
 WHERE a.deleted_at IS NULL ORDER BY m.sort_order, a.sort_order;

\echo '--- REGRESSAO: inverter as 2 aulas do modulo destino (troca no mesmo statement) ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT * FROM academia.reorder_aulas(
  'cccccccc-0000-0000-0000-000000000002',
  ARRAY['dddddddd-0000-0000-0000-000000000003',
        'dddddddd-0000-0000-0000-000000000002']::uuid[]);
COMMIT;

\echo '--- aula 3 sem progresso: deve APAGAR de verdade ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT academia.admin_delete_aula('dddddddd-0000-0000-0000-000000000003') AS resultado;
COMMIT;
SELECT count(*) AS aulas_na_tabela, count(*) FILTER (WHERE deleted_at IS NULL) AS ativas
  FROM academia.aulas;

\echo '--- historico do aluno intacto apos tudo isso ---'
SELECT count(*) AS completions FROM academia.aula_completions;
SELECT count(*) AS eventos FROM academia.atividade_log;
