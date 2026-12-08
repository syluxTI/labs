-- Conteúdo de demonstração da Academia do Gestor, para testar no localhost.
--
--   npm run seed:academia            # só o conteúdo
--   npm run seed:academia -- <email> # conteúdo + libera para esse cliente
--
-- NÃO rode contra produção. Nada aqui é conteúdo real do curso.
--
-- Os vídeos são os TRÊS do onboarding do Vanguard
-- (src/components/onboarding/OnboardingTabs.tsx), que são ids reais do Panda da
-- BRL e tocam de verdade. As aulas do Vanguard local não servem: a única que
-- existe tem URL de semente ('player.pandavideo.com.br/seed-aula-1') e o player
-- ficaria preto — o que faria você suspeitar do código da Academia por um
-- problema que é do dado.
--
-- Como só existem três vídeos reais, eles se repetem entre os módulos. Para o
-- teste isso é irrelevante: o que se está exercitando é o desbloqueio
-- sequencial, o exercício no meio da aula e as provas.
--
-- Re-executável: limpa o que este mesmo seed criou (marcado por slug/título) e
-- recria. Não toca em matrícula nem em progresso de aluno.

\set ON_ERROR_STOP on

-- ---------------------------------------------------------------------------
-- Limpeza do que este seed cria (na ordem das FKs)
-- ---------------------------------------------------------------------------
DELETE FROM academia.questoes q USING academia.avaliacoes a
 WHERE q.avaliacao_id = a.id AND a.title LIKE '[demo]%';
DELETE FROM academia.avaliacoes WHERE title LIKE '[demo]%';
DELETE FROM academia.materiais WHERE title LIKE '[demo]%';
DELETE FROM academia.aulas WHERE title LIKE '[demo]%';
DELETE FROM academia.modulos WHERE title LIKE '[demo]%';
DELETE FROM academia.boas_vindas_passos WHERE title LIKE '[demo]%';
DELETE FROM academia.diagnostico_perguntas p USING academia.diagnostico_blocos b
 WHERE p.bloco_id = b.id AND b.slug LIKE 'demo-%';
DELETE FROM academia.diagnostico_blocos WHERE slug LIKE 'demo-%';

-- ---------------------------------------------------------------------------
-- 1. Boas-vindas — os três vídeos do onboarding do Vanguard
-- ---------------------------------------------------------------------------
-- `order_index` tem unique global; começamos de 100 para não colidir com o que
-- você tenha cadastrado à mão.
INSERT INTO academia.boas_vindas_passos (title, subtitle, body, panda_video_url, panda_video_id, thumbnail_url, order_index, is_published)
VALUES
 ('[demo] Palavras do CEO', 'Comece por aqui',
  'Vídeo real do onboarding do Vanguard, reaproveitado para testar o fluxo.',
  'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7877b2b5-5fb8-4f77-89f3-87aa7d8f977c',
  '7877b2b5-5fb8-4f77-89f3-87aa7d8f977c',
  'https://b-vz-7b5690ca-b56.tv.pandavideo.com.br/7877b2b5-5fb8-4f77-89f3-87aa7d8f977c/thumbnail.jpg',
  100, true),
 ('[demo] Como trabalhamos', 'O método',
  'Segundo passo. O aluno só chega aqui depois de confirmar o anterior.',
  'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=948414a4-9c1f-4ea7-8f7e-e23fb8af19f7',
  '948414a4-9c1f-4ea7-8f7e-e23fb8af19f7',
  'https://b-vz-7b5690ca-b56.tv.pandavideo.com.br/948414a4-9c1f-4ea7-8f7e-e23fb8af19f7/thumbnail.jpg',
  101, true),
 ('[demo] O programa', 'O que vem pela frente',
  'Último passo: confirmá-lo libera o diagnóstico.',
  'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=57f32e85-a1d4-4de1-8ba3-0b143042667a',
  '57f32e85-a1d4-4de1-8ba3-0b143042667a',
  'https://b-vz-7b5690ca-b56.tv.pandavideo.com.br/57f32e85-a1d4-4de1-8ba3-0b143042667a/thumbnail.jpg',
  102, true);

-- ---------------------------------------------------------------------------
-- 2. Diagnóstico — três blocos publicados
-- ---------------------------------------------------------------------------
-- Só `escala` pontua a nota (TIPOS_PONTUAVEIS), então cada bloco tem escalas
-- para o gráfico por área do CS sair preenchido, mais um tipo diferente para
-- exercitar o renderizador.
INSERT INTO academia.diagnostico_blocos (id, title, slug, description, order_index, is_published) VALUES
 ('d0d00000-0000-4000-8000-000000000001','[demo] Gestão Financeira','demo-financeiro','Caixa, custos e preço', 100, true),
 ('d0d00000-0000-4000-8000-000000000002','[demo] Vendas','demo-vendas','Processo comercial e conversão', 101, true),
 ('d0d00000-0000-4000-8000-000000000003','[demo] Pessoas','demo-pessoas','Equipe, rotina e delegação', 102, true);

INSERT INTO academia.diagnostico_perguntas (bloco_id, text, description, input_type, config, order_index, is_required, weight) VALUES
 ('d0d00000-0000-4000-8000-000000000001','Acompanho o fluxo de caixa toda semana.',NULL,'escala','{}',0,true,1.0),
 ('d0d00000-0000-4000-8000-000000000001','Separo as finanças pessoais das da empresa.',NULL,'escala','{}',1,true,1.0),
 ('d0d00000-0000-4000-8000-000000000001','Sei exatamente qual é a margem de cada produto.',NULL,'escala','{}',2,true,1.0),
 ('d0d00000-0000-4000-8000-000000000001','Qual foi o faturamento médio dos últimos 6 meses?',NULL,'moeda','{}',3,false,1.0),

 ('d0d00000-0000-4000-8000-000000000002','Tenho um processo de vendas documentado.',NULL,'escala','{}',0,true,1.0),
 ('d0d00000-0000-4000-8000-000000000002','Acompanho a taxa de conversão das oportunidades.',NULL,'escala','{}',1,true,1.0),
 ('d0d00000-0000-4000-8000-000000000002','Quais canais de aquisição você usa hoje?',NULL,'escolha_multipla',
  '{"opcoes":["Indicação","Redes sociais","Tráfego pago","Loja física","Prospecção ativa"]}',2,true,1.0),

 ('d0d00000-0000-4000-8000-000000000003','A equipe conhece as metas individuais.',NULL,'escala','{}',0,true,1.0),
 ('d0d00000-0000-4000-8000-000000000003','Consigo me ausentar uma semana sem a operação parar.',NULL,'escala','{}',1,true,1.0),
 ('d0d00000-0000-4000-8000-000000000003','Quantas pessoas trabalham na empresa hoje?',NULL,'numero','{}',2,true,1.0);

-- ---------------------------------------------------------------------------
-- 3. Trilha — dois módulos, três aulas
-- ---------------------------------------------------------------------------
INSERT INTO academia.modulos (id, title, subtitle, description, sort_order, is_published) VALUES
 ('c0de0000-0000-4000-8000-000000000001','[demo] Módulo 1 — Gestão do dia a dia','Rituais e caixa',
  'Como organizar a rotina e enxergar o dinheiro da empresa.', 100, true),
 ('c0de0000-0000-4000-8000-000000000002','[demo] Módulo 2 — Vendas','Processo comercial',
  'Do primeiro contato ao fechamento.', 101, true);

INSERT INTO academia.aulas (id, modulo_id, title, description, duration, panda_video_url, panda_video_id, thumbnail_url, sort_order, is_published) VALUES
 ('a01a0000-0000-4000-8000-000000000001','c0de0000-0000-4000-8000-000000000001',
  '[demo] Aula 1 — Os rituais de gestão','Reuniões, indicadores e cadência.','12:30',
  'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7877b2b5-5fb8-4f77-89f3-87aa7d8f977c',
  '7877b2b5-5fb8-4f77-89f3-87aa7d8f977c',
  'https://b-vz-7b5690ca-b56.tv.pandavideo.com.br/7877b2b5-5fb8-4f77-89f3-87aa7d8f977c/thumbnail.jpg', 0, true),
 ('a01a0000-0000-4000-8000-000000000002','c0de0000-0000-4000-8000-000000000001',
  '[demo] Aula 2 — Enxergando o caixa','Entradas, saídas e o que sobra.','09:45',
  'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=948414a4-9c1f-4ea7-8f7e-e23fb8af19f7',
  '948414a4-9c1f-4ea7-8f7e-e23fb8af19f7',
  'https://b-vz-7b5690ca-b56.tv.pandavideo.com.br/948414a4-9c1f-4ea7-8f7e-e23fb8af19f7/thumbnail.jpg', 1, true),
 ('a01a0000-0000-4000-8000-000000000003','c0de0000-0000-4000-8000-000000000002',
  '[demo] Aula 3 — O funil na prática','Etapas, critérios e passagem de bastão.','15:00',
  'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=57f32e85-a1d4-4de1-8ba3-0b143042667a',
  '57f32e85-a1d4-4de1-8ba3-0b143042667a',
  'https://b-vz-7b5690ca-b56.tv.pandavideo.com.br/57f32e85-a1d4-4de1-8ba3-0b143042667a/thumbnail.jpg', 0, true);

-- ---------------------------------------------------------------------------
-- 4. Avaliações — exercício na aula, prova de módulo, prova final
-- ---------------------------------------------------------------------------
-- O exercício de aula é o caso mais interessante de testar: ele trava a
-- conclusão da Aula 1 até ser aprovado, e portanto trava a Aula 2.
-- `trigger_at_percent` + `blocks_video` é o exercício que interrompe a aula no
-- meio: aos 40% o player abre a pergunta e não deixa seguir sem responder.
INSERT INTO academia.avaliacoes (id, scope, kind, modulo_id, aula_id, title, description,
                                 trigger_at_percent, blocks_video, passing_score, max_attempts, is_published) VALUES
 ('a7a10000-0000-4000-8000-000000000001','aula','exercicio','c0de0000-0000-4000-8000-000000000001','a01a0000-0000-4000-8000-000000000001',
  '[demo] Exercício — rituais','Responda para concluir a aula.', 40, true, 50, NULL, true),
 ('a7a10000-0000-4000-8000-000000000002','modulo','prova','c0de0000-0000-4000-8000-000000000001',NULL,
  '[demo] Prova do Módulo 1','Aplicada ao fim do módulo.', NULL, false, 60, 3, true),
 ('a7a10000-0000-4000-8000-000000000003','trilha','prova',NULL,NULL,
  '[demo] Prova final da Academia','Cobre os dois módulos.', NULL, false, 70, 2, true);

INSERT INTO academia.questoes (avaliacao_id, text, input_type, config, points, order_index) VALUES
 ('a7a10000-0000-4000-8000-000000000001','Com que frequência a reunião de gestão deve acontecer?','radio',
  '{"options":["Diária","Semanal","Mensal","Quando surgir problema"],"answer":"Semanal"}', 1, 0),
 ('a7a10000-0000-4000-8000-000000000001','O que NÃO deveria entrar na pauta da reunião semanal?','radio',
  '{"options":["Indicadores da semana","Gargalos","Fofoca do setor","Próximos passos"],"answer":"Fofoca do setor"}', 1, 1),

 ('a7a10000-0000-4000-8000-000000000002','Marque tudo que faz parte do fluxo de caixa:','checkbox',
  '{"options":["Entradas","Saídas","Saldo projetado","Cor da fachada"],"answer":["Entradas","Saídas","Saldo projetado"]}', 2, 0),
 ('a7a10000-0000-4000-8000-000000000002','Quanto sobrou no mês, em reais?','numero','{"answer":1500,"tolerancia":100}', 1, 1),
 ('a7a10000-0000-4000-8000-000000000002','Explique como você controla as contas a pagar hoje.','textarea','{}', 2, 2),

 ('a7a10000-0000-4000-8000-000000000003','Qual etapa vem primeiro no funil?','radio',
  '{"options":["Proposta","Prospecção","Fechamento","Pós-venda"],"answer":"Prospecção"}', 1, 0),
 ('a7a10000-0000-4000-8000-000000000003','De 1 a 5, quanto seu processo está documentado?','escala','{}', 1, 1),
 ('a7a10000-0000-4000-8000-000000000003','Coloque as etapas na ordem:','ordenar',
  '{"options":["Prospecção","Qualificação","Proposta","Fechamento"],"answer":["Prospecção","Qualificação","Proposta","Fechamento"]}', 2, 2);

\echo ''
\echo '  Conteúdo de demonstração criado:'
SELECT
  (SELECT count(*) FROM academia.boas_vindas_passos WHERE title LIKE '[demo]%') AS passos_boas_vindas,
  (SELECT count(*) FROM academia.diagnostico_blocos WHERE slug LIKE 'demo-%')   AS blocos_diagnostico,
  (SELECT count(*) FROM academia.diagnostico_perguntas p JOIN academia.diagnostico_blocos b ON b.id=p.bloco_id WHERE b.slug LIKE 'demo-%') AS perguntas,
  (SELECT count(*) FROM academia.modulos WHERE title LIKE '[demo]%')            AS modulos,
  (SELECT count(*) FROM academia.aulas WHERE title LIKE '[demo]%')              AS aulas,
  (SELECT count(*) FROM academia.avaliacoes WHERE title LIKE '[demo]%')         AS avaliacoes;
