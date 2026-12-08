-- Smoke test do Bloco 3a da Academia: jornada, boas-vindas e diagnóstico.
--
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres < supabase/tests/academia_bloco3a_jornada.sql
--
-- Re-executável. NÃO rode contra produção.
--
-- Cobre: etapa inicial, travamento do diagnóstico antes das boas-vindas,
-- avanço de etapa ao confirmar o último passo, idempotência (reconfirmar não
-- rebobina), retomada de sessão, upsert de resposta, recusa de conclusão com
-- obrigatória em aberto, cálculo de nota geral e por bloco, e o override do
-- admin.

\set ON_ERROR_STOP on
\set QUIET on

BEGIN;
DELETE FROM academia.diagnostico_bloco_scores;
DELETE FROM academia.diagnostico_respostas;
DELETE FROM academia.diagnostico_sessoes;
DELETE FROM academia.diagnostico_perguntas;
DELETE FROM academia.diagnostico_blocos;
DELETE FROM academia.boas_vindas_progresso;
DELETE FROM academia.boas_vindas_passos;
DELETE FROM academia.atividade_log;
DELETE FROM academia.matriculas;
DELETE FROM shared.company_entitlements WHERE product='academia';
DELETE FROM shared.user_roles_v2 WHERE product='academia';

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin.j@test.local','',now(),now()),
  ('aaaaaaaa-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno.j@test.local','',now(),now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.profiles (id, email, full_name) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001','admin.j@test.local','Admin'),
  ('aaaaaaaa-0000-0000-0000-000000000002','aluno.j@test.local','Aluno')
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

-- Conteúdo: 2 passos de boas-vindas, 2 blocos de diagnóstico.
INSERT INTO academia.boas_vindas_passos (id, title, panda_video_url, order_index) VALUES
 ('11111111-0000-0000-0000-000000000001','Bem-vindo à Academia','https://p/bv1',0),
 ('11111111-0000-0000-0000-000000000002','Como a plataforma funciona','https://p/bv2',1);

INSERT INTO academia.diagnostico_blocos (id, title, slug, order_index, is_published) VALUES
 ('22222222-0000-0000-0000-000000000001','Gestão','gestao',0,true),
 ('22222222-0000-0000-0000-000000000002','Vendas','vendas',1,true);

INSERT INTO academia.diagnostico_perguntas (id, bloco_id, text, input_type, order_index, is_required) VALUES
 ('33333333-0000-0000-0000-000000000001','22222222-0000-0000-0000-000000000001','Você acompanha o caixa?','escala',0,true),
 ('33333333-0000-0000-0000-000000000002','22222222-0000-0000-0000-000000000001','Descreva sua rotina','texto',1,false),
 ('33333333-0000-0000-0000-000000000003','22222222-0000-0000-0000-000000000002','Tem processo de vendas?','escala',0,true);

\set QUIET off

\echo ''
\echo '=== 1. ETAPA INICIAL = boas_vindas ==='
SELECT etapa FROM academia.matriculas;

\echo ''
\echo '=== 2. DIAGNOSTICO TRAVADO antes das boas-vindas ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.iniciar_diagnostico();
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 3. CONFIRMAR passo 1: ainda em boas_vindas ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.confirmar_passo_boas_vindas('11111111-0000-0000-0000-000000000001') AS etapa;
COMMIT;

\echo '--- confirmar passo 2: avanca para diagnostico ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.confirmar_passo_boas_vindas('11111111-0000-0000-0000-000000000002') AS etapa;
COMMIT;

\echo ''
\echo '=== 4. DIAGNOSTICO: sessao unica e retomada ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.iniciar_diagnostico() AS s1 \gset
SELECT academia.iniciar_diagnostico() AS s2 \gset
COMMIT;
SELECT count(*) AS sessoes_criadas FROM academia.diagnostico_sessoes;
SELECT :'s1' = :'s2' AS retomou_a_mesma;

\echo ''
\echo '=== 5. CONCLUIR com obrigatoria em aberto deve FALHAR ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT * FROM academia.concluir_diagnostico();
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 6. RESPONDER (com upsert: responde 2, corrige para 4) ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.salvar_resposta_diagnostico('33333333-0000-0000-0000-000000000001','2'::jsonb, 2);
SELECT academia.salvar_resposta_diagnostico('33333333-0000-0000-0000-000000000001','4'::jsonb, 4);
SELECT academia.salvar_resposta_diagnostico('33333333-0000-0000-0000-000000000003','2'::jsonb, 2);
COMMIT;
SELECT count(*) AS respostas_gravadas FROM academia.diagnostico_respostas;
SELECT value, raw_score FROM academia.diagnostico_respostas
 WHERE pergunta_id='33333333-0000-0000-0000-000000000001';

\echo ''
\echo '=== 7. CONCLUIR: calcula nota geral e por bloco, avanca a etapa ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT * FROM academia.concluir_diagnostico();
COMMIT;
SELECT etapa FROM academia.matriculas;

\echo '--- notas por bloco (Gestao 4 -> 75, Vendas 2 -> 25) ---'
SELECT b.title, s.raw_score, s.weighted_score, s.maturity_level
  FROM academia.diagnostico_bloco_scores s
  JOIN academia.diagnostico_blocos b ON b.id = s.bloco_id
 ORDER BY b.order_index;

\echo ''
\echo '=== 8. CONCLUIR DE NOVO nao tem efeito (idempotente) ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT * FROM academia.concluir_diagnostico();
\set ON_ERROR_STOP on
ROLLBACK;

\echo '--- iniciar_diagnostico devolve a sessao concluida, sem reabrir ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.iniciar_diagnostico() AS s3 \gset
COMMIT;
SELECT :'s3' = :'s1' AS devolveu_a_concluida;
SELECT status FROM academia.diagnostico_sessoes;

\echo ''
\echo '=== 9. RECONFIRMAR boas-vindas nao rebobina a etapa ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT academia.confirmar_passo_boas_vindas('11111111-0000-0000-0000-000000000001') AS etapa;
COMMIT;

\echo ''
\echo '=== 10. ALUNO nao pode mexer na propria etapa; ADMIN pode ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT academia.admin_set_etapa((SELECT id FROM academia.matriculas), 'concluida');
\set ON_ERROR_STOP on
ROLLBACK;

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT academia.admin_set_etapa((SELECT id FROM academia.matriculas), 'diagnostico');
COMMIT;
SELECT etapa AS etapa_apos_override FROM academia.matriculas;

\echo ''
\echo '=== 11. TRAJETORIA ==='
SELECT event_type, count(*) FROM academia.atividade_log GROUP BY 1 ORDER BY 1;
