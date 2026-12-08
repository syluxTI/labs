-- Smoke test da importação do diagnóstico por PDF (Academia).
--
--   docker exec -i supabase_db_blrufsaciiefiujeeifn \
--     psql -U postgres -d postgres < supabase/tests/academia_importacao_diagnostico.sql
--
-- Re-executável. NÃO rode contra produção.
--
-- Cobre: RLS só-admin, trava de um job em voo (índice parcial único), recusa de
-- aplicar fora do estado 'pronto', validação da prévia (vazia / bloco sem
-- perguntas / tipo desconhecido), aplicação preservando a ordem global dos
-- blocos que já existiam, dedup de slug, is_published=false, e idempotência
-- (aplicar duas vezes).

\set ON_ERROR_STOP on
\set QUIET on

BEGIN;
DELETE FROM academia.diagnostico_importacoes;
DELETE FROM academia.diagnostico_respostas;
DELETE FROM academia.diagnostico_sessoes;
DELETE FROM academia.diagnostico_perguntas;
DELETE FROM academia.diagnostico_blocos;
DELETE FROM academia.matriculas;
DELETE FROM shared.company_entitlements WHERE product='academia';
DELETE FROM shared.user_roles_v2 WHERE product='academia';

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','admin.i@test.local','',now(),now()),
  ('aaaaaaaa-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','aluno.i@test.local','',now(),now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.profiles (id, email, full_name) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001','admin.i@test.local','Admin'),
  ('aaaaaaaa-0000-0000-0000-000000000002','aluno.i@test.local','Aluno')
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

-- Um bloco que JÁ existe, para provar que a importação entra depois dele.
INSERT INTO academia.diagnostico_blocos (id, title, slug, order_index, is_published)
VALUES ('22222222-0000-0000-0000-000000000009','Bloco Antigo','gestao',0,true);

\set QUIET off

\echo ''
\echo '=== 1. RLS: aluno nao enxerga importacoes; admin sim ==='
INSERT INTO academia.diagnostico_importacoes (id, storage_path, file_name, created_by)
VALUES ('cccccccc-0000-0000-0000-000000000001','diagnostico-import/x.pdf','questionario.pdf',
        'aaaaaaaa-0000-0000-0000-000000000001');

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT count(*) AS visivel_para_aluno FROM academia.diagnostico_importacoes;
COMMIT;

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT count(*) AS visivel_para_admin FROM academia.diagnostico_importacoes;
COMMIT;

\echo ''
\echo '=== 2. SO UM JOB EM VOO: segundo pendente deve bater 23505 ==='
\set ON_ERROR_STOP off
INSERT INTO academia.diagnostico_importacoes (storage_path, file_name)
VALUES ('diagnostico-import/y.pdf','outro.pdf');
\set ON_ERROR_STOP on

\echo '--- mas depois que o primeiro sai de voo, o proximo entra ---'
UPDATE academia.diagnostico_importacoes SET status='falhou' WHERE id='cccccccc-0000-0000-0000-000000000001';
INSERT INTO academia.diagnostico_importacoes (id, storage_path, file_name)
VALUES ('cccccccc-0000-0000-0000-000000000002','diagnostico-import/y.pdf','outro.pdf');
SELECT count(*) AS total_jobs FROM academia.diagnostico_importacoes;

\echo ''
\echo '=== 3. APLICAR fora de pronto deve FALHAR ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT * FROM academia.aplicar_importacao_diagnostico('cccccccc-0000-0000-0000-000000000002');
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 4. ALUNO nao pode aplicar ==='
UPDATE academia.diagnostico_importacoes
   SET status='pronto', resultado='{"blocos":[{"title":"Gestão","slug":"gestao","perguntas":[{"text":"P1","input_type":"escala"}]}]}'::jsonb
 WHERE id='cccccccc-0000-0000-0000-000000000002';

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT * FROM academia.aplicar_importacao_diagnostico('cccccccc-0000-0000-0000-000000000002');
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 5. PREVIA INVALIDA: bloco sem perguntas ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
UPDATE academia.diagnostico_importacoes
   SET rascunho='{"blocos":[{"title":"Vazio","slug":"vazio","perguntas":[]}]}'::jsonb
 WHERE id='cccccccc-0000-0000-0000-000000000002';
\set ON_ERROR_STOP off
SELECT * FROM academia.aplicar_importacao_diagnostico('cccccccc-0000-0000-0000-000000000002');
\set ON_ERROR_STOP on
ROLLBACK;

\echo '--- tipo de resposta desconhecido ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
UPDATE academia.diagnostico_importacoes
   SET rascunho='{"blocos":[{"title":"X","slug":"x","perguntas":[{"text":"P","input_type":"carrossel"}]}]}'::jsonb
 WHERE id='cccccccc-0000-0000-0000-000000000002';
\set ON_ERROR_STOP off
SELECT * FROM academia.aplicar_importacao_diagnostico('cccccccc-0000-0000-0000-000000000002');
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 5b. REMOVIDAS na previa nao podem ser importadas (regressao) ==='
-- A prévia marca `removida`/`removido` em vez de dar splice (permite desfazer e
-- faz o diff contra a proposta fazer sentido). A RPC lê o rascunho PERSISTIDO,
-- então é ela quem tem que respeitar as marcações — o filtro que existia só no
-- frontend nunca estava no caminho do aplicar.
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
UPDATE academia.diagnostico_importacoes
   SET rascunho='{"blocos":[
         {"title":"Fica","slug":"fica","perguntas":[
            {"text":"Sobrevive","input_type":"escala"},
            {"text":"Removida","input_type":"escala","removida":true}]},
         {"title":"Bloco Removido","slug":"bloco-removido","perguntas":[
            {"text":"Nao deve entrar","input_type":"escala"}],"removido":true},
         {"title":"Esvaziado","slug":"esvaziado","perguntas":[
            {"text":"Unica, removida","input_type":"escala","removida":true}]}
       ]}'::jsonb
 WHERE id='cccccccc-0000-0000-0000-000000000002';
SELECT * FROM academia.aplicar_importacao_diagnostico('cccccccc-0000-0000-0000-000000000002');
\echo '--- esperado: SO o bloco "Fica", com 1 pergunta ("Sobrevive") ---'
SELECT b.title, q.text FROM academia.diagnostico_perguntas q
  JOIN academia.diagnostico_blocos b ON b.id=q.bloco_id
 WHERE b.slug LIKE 'fica%' OR b.slug LIKE 'bloco-removido%' OR b.slug LIKE 'esvaziado%'
 ORDER BY b.order_index, q.order_index;
ROLLBACK;

\echo '--- tudo removido -> falha, nao importa nada ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
UPDATE academia.diagnostico_importacoes
   SET rascunho='{"blocos":[{"title":"X","slug":"x","perguntas":[
         {"text":"P","input_type":"escala","removida":true}]}]}'::jsonb
 WHERE id='cccccccc-0000-0000-0000-000000000002';
\set ON_ERROR_STOP off
SELECT * FROM academia.aplicar_importacao_diagnostico('cccccccc-0000-0000-0000-000000000002');
\set ON_ERROR_STOP on
ROLLBACK;

\echo '--- tipo invalido em pergunta REMOVIDA nao trava a importacao ---'
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
UPDATE academia.diagnostico_importacoes
   SET rascunho='{"blocos":[{"title":"Y","slug":"y","perguntas":[
         {"text":"Boa","input_type":"escala"},
         {"text":"Lixo","input_type":"carrossel","removida":true}]}]}'::jsonb
 WHERE id='cccccccc-0000-0000-0000-000000000002';
SELECT titulo, perguntas FROM academia.aplicar_importacao_diagnostico('cccccccc-0000-0000-0000-000000000002');
ROLLBACK;

\echo ''
\echo '=== 6. APLICAR de verdade: o rascunho vence o resultado ==='
UPDATE academia.diagnostico_importacoes
   SET rascunho = '{"blocos":[
         {"title":"Gestão","slug":"gestao","description":"Rotina e caixa","perguntas":[
            {"text":"Você acompanha o caixa?","input_type":"escala"},
            {"text":"Descreva sua rotina","input_type":"texto","is_required":false}]},
         {"title":"Vendas","slug":"vendas","perguntas":[
            {"text":"Tem processo de vendas?","input_type":"escala"},
            {"text":"Quais canais usa?","input_type":"escolha_multipla","config":{"opcoes":["Loja","Online"]}}]}
       ]}'::jsonb
 WHERE id='cccccccc-0000-0000-0000-000000000002';

BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT * FROM academia.aplicar_importacao_diagnostico('cccccccc-0000-0000-0000-000000000002');
COMMIT;

\echo '--- os blocos novos entram DEPOIS do que ja existia, despublicados ---'
SELECT order_index, title, slug, is_published FROM academia.diagnostico_blocos ORDER BY order_index;

\echo '--- o slug "gestao" colidia com o bloco antigo e foi deduplicado ---'
SELECT slug FROM academia.diagnostico_blocos ORDER BY order_index;

\echo '--- perguntas com order_index por bloco e config preservado ---'
SELECT b.title, q.order_index, q.text, q.input_type, q.is_required, q.config
  FROM academia.diagnostico_perguntas q
  JOIN academia.diagnostico_blocos b ON b.id = q.bloco_id
 ORDER BY b.order_index, q.order_index;

\echo '--- job marcado como aplicado, com os ids do que criou ---'
SELECT status, applied_by IS NOT NULL AS tem_autor, array_length(applied_bloco_ids,1) AS blocos_criados
  FROM academia.diagnostico_importacoes WHERE id='cccccccc-0000-0000-0000-000000000002';

\echo ''
\echo '=== 7. APLICAR DE NOVO deve FALHAR (idempotencia) ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
\set ON_ERROR_STOP off
SELECT * FROM academia.aplicar_importacao_diagnostico('cccccccc-0000-0000-0000-000000000002');
\set ON_ERROR_STOP on
ROLLBACK;

\echo ''
\echo '=== 8. ALUNO nao ve os blocos importados (estao despublicados) ==='
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT count(*) AS blocos_visiveis_ao_aluno FROM academia.diagnostico_blocos;
COMMIT;
