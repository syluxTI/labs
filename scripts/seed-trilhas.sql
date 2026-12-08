-- Seed data for Trilhas — BRL Vanguard
-- All Panda Video m3u8 URLs converted to embed format for iframe playback.
-- Usage: psql $DATABASE_URL -f scripts/seed-trilhas.sql
--   or paste into Supabase SQL editor
--
-- NOTE: "Vanguard I.E" section omitted — same video URLs as Finanças + Marketing Digital.
--       If needed as a separate program, duplicate those modules with new IDs.

-- ══════════════════════════════════════════════════════════════════
-- MODULES
-- ══════════════════════════════════════════════════════════════════

INSERT INTO trilha_modulos (id, title, description, sort_order) VALUES
  -- BRL Onboarding
  ('a0000000-0000-0000-0000-000000000001', 'BRL Onboarding', 'Boas-vindas e integração', 0),
  ('a0000000-0000-0000-0000-000000000002', 'BRL Onboarding | Produtos', 'Conheça os produtos BRL', 1),

  -- Finanças (Módulo 1 do programa)
  ('a0000000-0000-0000-0000-000000000003', 'Finanças | Módulo 1 — Fundamentos', 'Introdução à gestão financeira', 2),
  ('a0000000-0000-0000-0000-000000000004', 'Finanças | Módulo 2 — Rotina Financeira', 'Controles diários e organização', 3),
  ('a0000000-0000-0000-0000-000000000005', 'Finanças | Módulo 3 — Precificação', 'Elementos do preço e margens', 4),
  ('a0000000-0000-0000-0000-000000000006', 'Finanças | Módulo 4 — Orçamento', 'Projeções de vendas e gastos', 5),
  ('a0000000-0000-0000-0000-000000000007', 'Finanças | Módulo 5 — Indicadores', 'Indicadores de desempenho', 6),
  ('a0000000-0000-0000-0000-000000000008', 'Finanças | Encontros', 'Encontros ao vivo de Finanças', 7),

  -- Marketing Digital (Módulo 2 do programa)
  ('a0000000-0000-0000-0000-000000000009', 'Marketing Digital | Módulo 1 — Fundamentos', 'Bases do marketing digital', 8),
  ('a0000000-0000-0000-0000-00000000000a', 'Marketing Digital | Módulo 2 — Funil e Esteira', 'Etapas do funil e esteira de marketing', 9),
  ('a0000000-0000-0000-0000-00000000000b', 'Marketing Digital | Módulo 3 — Vendas na Prática', 'Negócio, produto e funil de vendas', 10),
  ('a0000000-0000-0000-0000-00000000000c', 'Marketing Digital | Módulo 4 — Nicho e Valor', 'Gerando valor e definindo nicho', 11),
  ('a0000000-0000-0000-0000-00000000000d', 'Marketing Digital | Módulo 5 — Esteira de Conteúdo', 'Definindo e construindo a esteira', 12),
  ('a0000000-0000-0000-0000-00000000000e', 'Marketing Digital | Módulo 6 — Métricas e KPIs', 'Resultados, indicadores e otimização', 13),
  ('a0000000-0000-0000-0000-00000000000f', 'Marketing Digital | Módulo 7 — Ferramentas', 'Instagram, anúncios pagos e páginas', 14),
  ('a0000000-0000-0000-0000-000000000010', 'Marketing Digital | Encontros', 'Encontros ao vivo de Marketing', 15),

  -- Vendas (Módulo 3 do programa)
  ('a0000000-0000-0000-0000-000000000011', 'Vendas | Módulo 1 — Tecnologia e Vendas', 'O jogo das vendas e canais digitais', 16),
  ('a0000000-0000-0000-0000-000000000012', 'Vendas | Módulo 2 — Conexão e Persuasão', 'Pilares, ZMOT e atendimento', 17),
  ('a0000000-0000-0000-0000-000000000013', 'Vendas | Módulo 3 — Diagnóstico Comercial', 'Avaliando seu processo de vendas', 18),
  ('a0000000-0000-0000-0000-000000000014', 'Vendas | Módulo 4 — Funil de Vendas', 'Atrair, converter e fechar negócios', 19),
  ('a0000000-0000-0000-0000-000000000015', 'Vendas | Módulo 5 — Automação e IA', 'Tecnologia vendendo por você', 20),
  ('a0000000-0000-0000-0000-000000000016', 'Vendas | Módulo 6 — Oferta e Pitch', 'Ofertas irresistíveis e storytelling', 21),
  ('a0000000-0000-0000-0000-000000000017', 'Vendas | Módulo 7 — Objeções', 'Quebrando objeções e rapport', 22),
  ('a0000000-0000-0000-0000-000000000018', 'Vendas | Módulo 8 — Pós-Venda', 'Retenção e customer success', 23),
  ('a0000000-0000-0000-0000-000000000019', 'Vendas | Encontros', 'Encontros ao vivo de Vendas', 24),

  -- Cultura e Liderança (Módulo 4 do programa)
  ('a0000000-0000-0000-0000-00000000001a', 'Cultura e Liderança | Módulo 1 — Cultura Organizacional', 'DNA invisível e inovação cultural', 25),
  ('a0000000-0000-0000-0000-00000000001b', 'Cultura e Liderança | Módulo 2 — Liderança', 'Liderança de dentro para fora', 26),
  ('a0000000-0000-0000-0000-00000000001c', 'Cultura e Liderança | Módulo 3 — Inovação', 'Inovação na prática', 27),
  ('a0000000-0000-0000-0000-00000000001d', 'Cultura e Liderança | Encontros', 'Encontros ao vivo de Cultura e Liderança', 28),

  -- Gestão Empresarial (Módulo 5 do programa)
  ('a0000000-0000-0000-0000-00000000001e', 'Gestão Empresarial | Aulas', 'Comportamento empreendedor e gestão', 29),
  ('a0000000-0000-0000-0000-00000000001f', 'Gestão Empresarial | Encontros', 'Encontros ao vivo de Gestão', 30),

  -- Planejamento Estratégico (Módulo 6 do programa)
  ('a0000000-0000-0000-0000-000000000020', 'Planejamento Estratégico', 'Planejamento estratégico com Ravell Nava', 31),

  -- Extras
  ('a0000000-0000-0000-0000-000000000021', 'Monitoria Semanal', 'Monitorias temáticas semanais', 32),
  ('a0000000-0000-0000-0000-000000000022', 'Vanguard | Bônus', 'Conteúdos bônus e convidados especiais', 33),
  ('a0000000-0000-0000-0000-000000000023', 'AGAPE', 'Encontros AGAPE', 34),
  ('a0000000-0000-0000-0000-000000000024', 'Falcon', 'Programa Falcon', 35);


-- ══════════════════════════════════════════════════════════════════
-- AULAS
-- ══════════════════════════════════════════════════════════════════

-- ── BRL Onboarding ───────────────────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'Onboarding — Código de Ética',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=5d0c18ff-14fb-47f6-9bcb-8185c6bc823e', 0),
  ('a0000000-0000-0000-0000-000000000001', 'Onboarding — Análise Comportamental',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=a7dd0323-7d04-48dd-bfe4-673307208b31', 1);

-- ── BRL Onboarding | Produtos ────────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000002', 'Produtos — BRL Educação',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=6c3435e9-e1ee-4efc-abf6-1934fa779316', 0),
  ('a0000000-0000-0000-0000-000000000002', 'Produtos — BRL Day',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=ffa54755-217d-4eb5-99b9-e0357cb7a559', 1),
  ('a0000000-0000-0000-0000-000000000002', 'Produtos — BRL Focus',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=56f85434-7af9-41e3-a884-5b091c46920a', 2),
  ('a0000000-0000-0000-0000-000000000002', 'Produtos — BRL Turbbo',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=1ccef62c-7b3c-4407-b26d-c977d952bb4f', 3);

-- ── Finanças | Módulo 1 — Fundamentos ────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000003', 'Introdução à Gestão Financeira',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=ae636dcd-d97b-4327-9dd3-a106e167655a', 0),
  ('a0000000-0000-0000-0000-000000000003', 'Conceitos Básicos — Contas a Pagar',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7cf7f598-df50-406b-a6aa-958d13532b07', 1),
  ('a0000000-0000-0000-0000-000000000003', 'Conceitos Básicos — Contas a Receber',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=403808f1-4256-445e-a814-033edf08f799', 2),
  ('a0000000-0000-0000-0000-000000000003', 'Conceitos Básicos — Conciliação Bancária',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=41e476b5-3ab4-448f-a954-bf6c7f3e1d37', 3),
  ('a0000000-0000-0000-0000-000000000003', 'Conceitos Básicos — Resultado de Caixa e Lucro',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=40070a84-427c-4f32-9ec4-0d0296381119', 4),
  ('a0000000-0000-0000-0000-000000000003', 'Plano de Contas na Prática',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=a023e810-7a17-4684-943b-3bf4ec6f9286', 5),
  ('a0000000-0000-0000-0000-000000000003', 'Principais Ferramentas de Gestão Financeira',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=949e8cb0-0fa6-4d77-9815-f9c5159da669', 6);

-- ── Finanças | Módulo 2 — Rotina Financeira ──────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000004', 'Controle Diário de Fechamento e Conferência de Caixas',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=1adb9a12-29ec-4f34-983b-a50b31df1443', 0),
  ('a0000000-0000-0000-0000-000000000004', 'Organizando as Contas a Pagar',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=f94bf6c9-11f1-415a-be21-706e18ed929b', 1),
  ('a0000000-0000-0000-0000-000000000004', 'Estruturando as Contas a Receber',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=c327f485-4941-46ce-8f35-3df25fcb075a', 2),
  ('a0000000-0000-0000-0000-000000000004', 'Conciliação Bancária Descomplicada',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=64b5fbb3-5b42-43c2-bf91-f0f7923721c5', 3);

-- ── Finanças | Módulo 3 — Precificação ───────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000005', 'Elementos do Preço',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=51882d45-5472-443e-8f0c-6be0432409dd', 0),
  ('a0000000-0000-0000-0000-000000000005', 'Gastos Fixos',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=9940748c-4522-437c-8768-e51ca4d581fd', 1),
  ('a0000000-0000-0000-0000-000000000005', 'Custo Direto',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=23e96469-48d4-436d-85e5-9fa23bdab2e0', 2),
  ('a0000000-0000-0000-0000-000000000005', 'Margem de Lucro',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=9054a329-2cce-4de6-9345-6361d2b860a1', 3),
  ('a0000000-0000-0000-0000-000000000005', 'Precificação de Serviços',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=ef4ecf41-9059-4fa6-872e-756c877c0195', 4),
  ('a0000000-0000-0000-0000-000000000005', 'Exemplos de Precificação de Serviços',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=0faa0fc6-61e6-4ce6-bdf2-76c33c20121b', 5),
  ('a0000000-0000-0000-0000-000000000005', 'Precificação de Serviços 2',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e8f3e9ca-da05-4eed-8f79-1809014082ab', 6),
  ('a0000000-0000-0000-0000-000000000005', 'Preço do Km Rodado',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=2041febc-809c-420e-ab86-109dea427d27', 7);

-- ── Finanças | Módulo 4 — Orçamento ──────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000006', 'Projeção de Vendas — Método 1',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=aa81e520-3441-4f11-8d4c-8f1aa758e5d9', 0),
  ('a0000000-0000-0000-0000-000000000006', 'Projeção de Vendas — Método 2',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=1739c23c-3a66-4d95-9cbc-b74af7ecdb24', 1),
  ('a0000000-0000-0000-0000-000000000006', 'Projeção de Gastos Variáveis',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e3bddc13-a42f-4f7e-8549-aa8d504d7c1b', 2),
  ('a0000000-0000-0000-0000-000000000006', 'Projeção de Gastos Fixos',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=1a438d35-02f2-460d-93de-acd009c95ef5', 3),
  ('a0000000-0000-0000-0000-000000000006', 'Gastos com Folha de Pagamento',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=c7809b20-a241-4e8b-b20e-fc01f3417743', 4),
  ('a0000000-0000-0000-0000-000000000006', 'Projeção de Gastos Financeiros',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=39ed4492-8b8d-44c3-84d4-5f64c4198d16', 5),
  ('a0000000-0000-0000-0000-000000000006', 'Receita Não Operacional e Pontos de Equilíbrio',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=183da5e3-534a-4a9f-bba1-808fba453b78', 6),
  ('a0000000-0000-0000-0000-000000000006', 'Preço Orçado x Realizado',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=5bc96691-c15e-45ce-9cf6-923c0455a219', 7);

-- ── Finanças | Módulo 5 — Indicadores ────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000007', 'Indicadores de Desempenho',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=da4e70bc-018a-4783-90e7-47f027bd516e', 0),
  ('a0000000-0000-0000-0000-000000000007', 'Pontos de Equilíbrio',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=29cc1615-7c06-4636-9b1f-3e12602c959f', 1),
  ('a0000000-0000-0000-0000-000000000007', 'Lucratividade e Rentabilidade',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=d64f7d0f-8e32-49dd-8ecb-3f24cad25e7f', 2),
  ('a0000000-0000-0000-0000-000000000007', 'Indicadores da Planilha',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=2ae79092-9a2f-43c8-833d-9439db05da45', 3);

-- ── Finanças | Encontros ─────────────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000008', '1º Encontro Online Finanças — 15/01/2025',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=dbb174d6-a4e1-4149-a8bc-77976fffb177', 0),
  ('a0000000-0000-0000-0000-000000000008', '2º Encontro Online Finanças',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=9b29e85b-065c-482a-bc80-735c0479c89a', 1),
  ('a0000000-0000-0000-0000-000000000008', 'Encontro Presencial Finanças — 08/02/2025',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=d53a8a7d-7611-4256-8954-bb7997471c97', 2),
  ('a0000000-0000-0000-0000-000000000008', '3º Encontro Online Finanças — 12/02/2025',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=94390a66-a884-43bd-9fa1-143cf5f7883c', 3),
  ('a0000000-0000-0000-0000-000000000008', '5º Encontro Online Finanças',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=3cf75367-3067-4eb1-a4f8-58bb27d5c946', 4);

-- ── Marketing Digital | Módulo 1 — Fundamentos ──────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000009', 'Fundamentos do Marketing Digital',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=da463a6f-60ac-4e88-abd8-781fd6fee684', 0),
  ('a0000000-0000-0000-0000-000000000009', 'Oportunidades Criadas pelo Marketing Digital',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e1662909-9908-4ca8-951c-d61fbaa022b2', 1),
  ('a0000000-0000-0000-0000-000000000009', 'O Básico Muito Bem Feito',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=93e201d7-a46d-477a-b023-fdf6c4751ac2', 2),
  ('a0000000-0000-0000-0000-000000000009', 'Marca Autêntica com Histórias',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=a37d319e-f512-4f0b-b1f0-21d41c8a1f67', 3),
  ('a0000000-0000-0000-0000-000000000009', 'Pense em Nichos',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=566c6b18-9a94-4783-8326-2a1a93125527', 4);

-- ── Marketing Digital | Módulo 2 — Funil e Esteira ───────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000000a', 'Etapas do Funil',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=b7f14a76-6223-47e3-bacc-569b3dfe65b4', 0),
  ('a0000000-0000-0000-0000-00000000000a', 'Esteira de Marketing',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=22c4d3bc-57e2-42bf-912f-e049e4710b99', 1);

-- ── Marketing Digital | Módulo 3 — Vendas na Prática ─────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000000b', 'Negócio e Produto',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=b8535802-6f7e-4118-82a0-e6fbad5c12e5', 0),
  ('a0000000-0000-0000-0000-00000000000b', 'Funil de Vendas',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=f14a2b84-7585-422f-ba29-9ff941c5838e', 1),
  ('a0000000-0000-0000-0000-00000000000b', 'Venda na Prática',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=fc4699a1-16cb-416d-9ef5-d209cbd44931', 2),
  ('a0000000-0000-0000-0000-00000000000b', 'Quanto Investir',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=5327e9b9-37b5-45cf-b3b0-02bc088cd344', 3);

-- ── Marketing Digital | Módulo 4 — Nicho e Valor ─────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000000c', 'Gerando Valor',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=fc4bfe34-40ce-49d1-8086-ca9654c49a01', 0),
  ('a0000000-0000-0000-0000-00000000000c', 'Definindo Nicho',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=104ff6fb-93bf-4f27-b518-3a4f14a74e8c', 1),
  ('a0000000-0000-0000-0000-00000000000c', 'Benchmarking',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=a3b8ccda-d516-476b-ac19-32bda5e0eae0', 2);

-- ── Marketing Digital | Módulo 5 — Esteira de Conteúdo ───────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000000d', 'Definindo a Esteira',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7bedf78d-0bcf-49db-b5d2-d1b5ea333356', 0),
  ('a0000000-0000-0000-0000-00000000000d', 'Construindo a Esteira',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=0b916e6a-f760-4e41-a043-b58c6ee9aa87', 1);

-- ── Marketing Digital | Módulo 6 — Métricas e KPIs ──────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000000e', 'Definindo, Medindo e Otimizando Resultados',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=81544495-0545-4369-a2cd-8d02f2d7645d', 0),
  ('a0000000-0000-0000-0000-00000000000e', 'O Que São os KPIs e Como Utilizar',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=0d40eb32-2e2d-4993-bafc-dfba557a80db', 1),
  ('a0000000-0000-0000-0000-00000000000e', 'Hipóteses e Aprendizado Contínuo',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7089464b-7f53-4ce6-ab9e-e5e439cf139e', 2),
  ('a0000000-0000-0000-0000-00000000000e', 'Dashboard e Análise de Dados',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=288c790e-9fb3-4566-8269-b1808e6958db', 3),
  ('a0000000-0000-0000-0000-00000000000e', 'Taxa de Conversão e Otimização',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=5d19db0c-72c3-4ac9-9fbf-fd46eeb2a710', 4),
  ('a0000000-0000-0000-0000-00000000000e', 'Principais Indicadores do Marketing Digital',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=f2825f3d-448e-41ea-815e-b71a71c22abd', 5);

-- ── Marketing Digital | Módulo 7 — Ferramentas ──────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000000f', 'Estruturando o seu Instagram',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=0d6f785a-f927-451d-8854-153871975301', 0),
  ('a0000000-0000-0000-0000-00000000000f', 'Estruturando Anúncios Pagos',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=2f927956-2d65-4ccf-acd0-cd7ccfa048b3', 1),
  ('a0000000-0000-0000-0000-00000000000f', 'Estruturando uma Página',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7b8be52e-4a1f-4249-b1d5-7b609fdf15f9', 2);

-- ── Marketing Digital | Encontros ────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000010', '1º Encontro Online — Marketing Digital',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e55a37f6-17b9-4fce-8eab-7665f70f416e', 0),
  ('a0000000-0000-0000-0000-000000000010', '2º Encontro Online — Marketing Digital',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=2ba5e386-33a8-4025-84d2-0544d2ac0734', 1),
  ('a0000000-0000-0000-0000-000000000010', 'Encontro Presencial — Marketing Digital',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=b59a90e4-1bc9-454b-913b-e132cf8a0ebe', 2),
  ('a0000000-0000-0000-0000-000000000010', '4º Encontro Online — 23/04/2025',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=6ec32679-b6a6-4b8a-9555-2450e140d648', 3);

-- ── Vendas | Módulo 1 — Tecnologia e Vendas ──────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000011', 'O Jogo das Vendas',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=03a88a6d-bc85-4320-aa96-a637b7228a1a', 0),
  ('a0000000-0000-0000-0000-000000000011', 'Como a Tecnologia Mudou a Forma de Vender',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=b5530f40-3217-4b00-9215-2886c49e181f', 1),
  ('a0000000-0000-0000-0000-000000000011', 'Redes Sociais como Canal de Venda',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=d8387ba6-4fa8-480e-b4d2-d7a61b6dcd3c', 2),
  ('a0000000-0000-0000-0000-000000000011', 'E-commerce e Marketplace',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7ebc2567-92a4-412a-b7fa-3e2098981e3c', 3),
  ('a0000000-0000-0000-0000-000000000011', 'IA e ChatBots — Atendimento Instantâneo Escalável',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=0d3a795c-ec19-4643-ab36-d629c79e1021', 4),
  ('a0000000-0000-0000-0000-000000000011', 'Estratégias Baseadas em Dados — Personalização e Previsão',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=55331189-d59f-4dd0-ae85-f3908b81c41d', 5);

-- ── Vendas | Módulo 2 — Conexão e Persuasão ──────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000012', 'Os 3 Pilares das Vendas que Ninguém te Contou',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=b4951515-2c8c-44ae-8425-0554cef2de76', 0),
  ('a0000000-0000-0000-0000-000000000012', 'O Conceito ZMOT e o Comportamento de Compra',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e3e20bd0-3769-4990-8dd3-0a06ebbc923c', 1),
  ('a0000000-0000-0000-0000-000000000012', 'Como Criar Conexões Autênticas e Persuasivas',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=da0c42ff-4482-4f5d-8c08-0e5e7a7af221', 2),
  ('a0000000-0000-0000-0000-000000000012', 'Atendimento Humanizado — A Personalização que Fideliza',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=04af3939-6742-4899-bd9c-e5deeed1d543', 3),
  ('a0000000-0000-0000-0000-000000000012', 'Avanços Tecnológicos e Geração de Valor',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=bc1483df-ad30-4e01-812e-04d831641c4a', 4);

-- ── Vendas | Módulo 3 — Diagnóstico Comercial ────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000013', 'Diagnóstico Comercial — O Processo de Vendas está Quebrado?',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=073d4e79-4a9e-4e43-8072-36f21ec0f54f', 0);

-- ── Vendas | Módulo 4 — Funil de Vendas ──────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000014', 'O Funil de Vendas que Funciona',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=68779da3-21b6-4d43-ab8d-9688e15e4d3b', 0),
  ('a0000000-0000-0000-0000-000000000014', 'Como Criar um Funil Híbrido para Aumentar Escala',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e574a1f1-3e5b-4592-b400-8781a858bad0', 1),
  ('a0000000-0000-0000-0000-000000000014', 'KPIs e Métricas Essenciais para Desempenho',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=6fabe9a9-d6b9-4649-949e-c1796dec1bef', 2),
  ('a0000000-0000-0000-0000-000000000014', 'Como Reduzir o CAC Sem Perder Qualidade',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7d2e44ff-7b10-48aa-a5f1-5938b01a6661', 3);

-- ── Vendas | Módulo 5 — Automação e IA ───────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000015', 'Automação e IA — A Tecnologia Pode Vender por Você',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=3eeba7b6-54f9-4ef5-8878-8f8b5d2d459c', 0),
  ('a0000000-0000-0000-0000-000000000015', 'Principais Ferramentas de IA no Mercado',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7ea6ae07-7f5b-4bdb-98f8-a6380573b543', 1),
  ('a0000000-0000-0000-0000-000000000015', 'O Impacto da Velocidade de Respostas no Fechamento',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=75bc6abf-5c5a-4929-98ba-9e3a62ee610b', 2),
  ('a0000000-0000-0000-0000-000000000015', 'Automação de Marketing e Nutrição de Leads',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e01bb6a0-b331-45bb-b74c-2f4e5064b0e6', 3),
  ('a0000000-0000-0000-0000-000000000015', 'CRM Inteligente x CRM Tradicional',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=3d65337e-9f19-48f5-8832-a4821529820c', 4);

-- ── Vendas | Módulo 6 — Oferta e Pitch ───────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000016', 'Construindo uma Oferta Irresistível',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=41640c86-955a-49d8-b618-d71bfb6ef025', 0),
  ('a0000000-0000-0000-0000-000000000016', 'Estratégias de Precificação Baseadas em Valor',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=9f65cd8e-cb4b-4fdf-bad6-5d73880285f8', 1),
  ('a0000000-0000-0000-0000-000000000016', 'Storytelling, Pitch e Script de Vendas',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=6390ae37-2fbe-4b4e-ae77-0ea142fc5bd7', 2),
  ('a0000000-0000-0000-0000-000000000016', 'Criando Pitch e Script de Vendas com ChatGPT',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=cbf607c9-cc53-428e-8bbb-65cfc0b88d20', 3),
  ('a0000000-0000-0000-0000-000000000016', 'Experiência do Cliente — Fidelização e Indicação',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=3bd25b78-1b15-4229-b49a-98af9dbf83c0', 4);

-- ── Vendas | Módulo 7 — Objeções ─────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000017', 'Criando o Mapa de Quebra de Objeções',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=fbfe14d1-c350-40b6-a4be-cdd0b7fbca64', 0),
  ('a0000000-0000-0000-0000-000000000017', 'Objeções Mais Comuns — Dados e Provas Sociais',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=eaa39c16-ad51-4c4a-a982-47666387faff', 1),
  ('a0000000-0000-0000-0000-000000000017', 'Como Criar Rapport e Abordagem Consultiva',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=feadf6c0-0db9-4b8e-91c8-c7111a01290c', 2),
  ('a0000000-0000-0000-0000-000000000017', 'Abordagem Construtiva — Ajudando o Cliente',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=ffdfaa86-357a-4040-b0ac-ae5dc8751b29', 3);

-- ── Vendas | Módulo 8 — Pós-Venda ───────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000018', 'Pós-Venda e Retenção — Como Ganhar com Quem Já Comprou',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=1163e5b1-52d1-4bb2-9a70-0c2846c31a9b', 0),
  ('a0000000-0000-0000-0000-000000000018', 'Customer Success — Garantindo Resultados Reais',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=0042438e-0402-4984-9373-699d5e78ce29', 1),
  ('a0000000-0000-0000-0000-000000000018', 'Como Medir e Escalar Resultados na Fidelização',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=8427d8ab-0868-4ba8-ad13-6a731cbce7e6', 2),
  ('a0000000-0000-0000-0000-000000000018', 'Mão na Massa — Estratégias Essenciais para Retenção',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=c60f4a17-8a3d-4771-bc7b-28935ec321cd', 3);

-- ── Vendas | Encontros ───────────────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000019', '1º Encontro Vendas Vanguard',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=bb4f7fa7-d343-483c-b407-8a404ac13ec5', 0),
  ('a0000000-0000-0000-0000-000000000019', '2º Encontro Vendas Vanguard',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=f44ea1b2-123e-477f-bf8c-4ffb98943046', 1),
  ('a0000000-0000-0000-0000-000000000019', 'Perguntas e Respostas — Ravell e Sidney',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=fe9de19c-203d-4d5b-a026-7ceef8de2ea4', 2),
  ('a0000000-0000-0000-0000-000000000019', 'Encontro Caito Maia — Junho 27',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e5e5f6c6-2d0e-4fe1-a747-85e5df5f1122', 3),
  ('a0000000-0000-0000-0000-000000000019', '3º Encontro Vendas Vanguard',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e59b97f6-3158-4a14-b8d7-d034f4f52fea', 4);

-- ── Cultura e Liderança | Módulo 1 — Cultura Organizacional ──────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000001a', 'DNA Invisível — Decifrando a Cultura Organizacional',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=994e26ee-f66a-4755-9042-a15a6240c089', 0),
  ('a0000000-0000-0000-0000-00000000001a', 'Códigos Culturais em Ação — Lições do Mundo Real',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7ac0641d-702c-4851-8fe5-ac535350baf4', 1),
  ('a0000000-0000-0000-0000-00000000001a', 'Mentes Abertas, Times Inovadores',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=3cafbdc2-953c-4c71-a339-fc5b1becbffc', 2),
  ('a0000000-0000-0000-0000-00000000001a', 'Confiança que Transforma — Times Ágeis e Colaborativos',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=35965b58-8595-4499-99c2-d58eda089952', 3);

-- ── Cultura e Liderança | Módulo 2 — Liderança ──────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000001b', 'Comece por Você — A Liderança de Dentro para Fora',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=fc0f2dff-e2f7-4342-849d-416bf605026c', 0),
  ('a0000000-0000-0000-0000-00000000001b', 'Liderança com Propósito — Do Hoje ao Amanhã',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e959b1c8-e801-4c47-9e39-b25bc8ea2d8e', 1),
  ('a0000000-0000-0000-0000-00000000001b', 'A Arte de Liderar Pessoas — Conexão e Influência',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=5b58e95c-274a-416d-870f-94978a8dce07', 2),
  ('a0000000-0000-0000-0000-00000000001b', 'Liderança em Ação — Ferramentas para Decidir e Delegar',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=c01a9a8e-a5ea-4009-9f48-62135c762929', 3);

-- ── Cultura e Liderança | Módulo 3 — Inovação ───────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000001c', 'Inovação na Prática — Por Que Inovar para Sobreviver',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=c9d3c932-595b-48d9-9a32-6b6a0a001314', 0),
  ('a0000000-0000-0000-0000-00000000001c', 'Da Tendência ao Comportamento — Inovações Centradas no Cliente',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=cab982fb-9a10-4219-9818-b888cae97ed7', 1),
  ('a0000000-0000-0000-0000-00000000001c', 'Tornando a Inovação Parte da Rotina',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=c2d79aff-c741-45e8-83cb-ee31f2d3959a', 2),
  ('a0000000-0000-0000-0000-00000000001c', 'Inovação e Tecnologia — Preparando-se para o Futuro',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=813984c0-b6a0-4b2e-9ccb-600fee8f645f', 3);

-- ── Cultura e Liderança | Encontros ──────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000001d', 'Perguntas e Respostas — Lilian',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=16b54c3e-e7aa-40e7-a4b1-5954c5835c26', 0);

-- ── Gestão Empresarial | Aulas ───────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000001e', 'Introdução ao Comportamento Empreendedor de Sucesso',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=c1caedb3-1d91-4db3-9014-eba0dbd185ad', 0),
  ('a0000000-0000-0000-0000-00000000001e', 'Indicadores Essenciais — Ação e Gestão Pautada em Dados',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=d7441589-5477-443c-aedf-610e09972a14', 1),
  ('a0000000-0000-0000-0000-00000000001e', 'Construindo Uma Cultura Organizacional Forte',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=a93570d8-029f-43b7-9040-66052ad59859', 2),
  ('a0000000-0000-0000-0000-00000000001e', 'Motivação e Retenção de Talentos',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=2775c516-4f17-4f94-8863-19464dc04308', 3),
  ('a0000000-0000-0000-0000-00000000001e', 'Do Visionário ao Integrador — Ideias em Execução',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=3e881199-03a7-410a-a5a9-9b604f0b5dce', 4),
  ('a0000000-0000-0000-0000-00000000001e', 'Gestão à Vista — Transparência, Indicadores e Metas',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=d304344b-5d66-4989-93b5-e450c11f2f39', 5),
  ('a0000000-0000-0000-0000-00000000001e', 'Como Delegar de Forma Eficiente — Passo a Passo',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=83ee04eb-c65f-4464-b040-0f6beefe30c2', 6),
  ('a0000000-0000-0000-0000-00000000001e', 'Gestão de Conflitos e Comunicação Interna',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=5b60a1b1-ec71-4367-be3f-1e78861665b7', 7),
  ('a0000000-0000-0000-0000-00000000001e', 'Formação de Equipes de Alto Desempenho',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=0c5dfdb0-0ba6-4aab-ad88-16086bfda856', 8),
  ('a0000000-0000-0000-0000-00000000001e', 'Relacionamento com Sócios e Alinhamento de Propósitos',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=667883a1-84bb-4c35-a336-75811033118b', 9);

-- ── Gestão Empresarial | Encontros ───────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-00000000001f', 'Perguntas e Respostas — Vagner (1)',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=75bf68f3-e7e8-4a47-ab43-ce1e0cbabffc', 0),
  ('a0000000-0000-0000-0000-00000000001f', 'Perguntas e Respostas 24/09 — Vagner',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=246409ae-083a-40d0-9aa8-61983830230d', 1),
  ('a0000000-0000-0000-0000-00000000001f', 'Perguntas e Respostas — Vagner (2)',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=c99a6538-0de3-4909-aaa1-dde6a646b43f', 2),
  ('a0000000-0000-0000-0000-00000000001f', 'Encontro Presencial 04/10 — Gestão Parte 1',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=bc1eb057-12d7-41d7-af29-89c74f9ad012', 3),
  ('a0000000-0000-0000-0000-00000000001f', 'Encontro Presencial 04/10 — Gestão Parte 2',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=172523c4-15ee-4e42-8fb9-c6274e29234e', 4);

-- ── Planejamento Estratégico ─────────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000020', 'Planejamento Estratégico com Ravell Nava',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=1a9b9650-6850-4b7a-9ebf-1b619d19bb82', 0),
  ('a0000000-0000-0000-0000-000000000020', 'Preparo do Time',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=75bac42e-e74c-4b5a-a456-860b6b2a6e50', 1),
  ('a0000000-0000-0000-0000-000000000020', 'Validação do Propósito da Empresa',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=0b2151e9-3420-4ddb-abe0-831be2185368', 2),
  ('a0000000-0000-0000-0000-000000000020', 'Análise dos Ambientes Internos e Externos',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=ec1926d6-a66b-4a46-9799-bf736794c85e', 3),
  ('a0000000-0000-0000-0000-000000000020', 'Definição dos Objetivos — Estratégicos, Táticos e Operacionais',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=6f390b15-261c-4463-b557-5e908318f93f', 4),
  ('a0000000-0000-0000-0000-000000000020', 'Planejamento Orçamentário — Definição de Orçamento',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=d1314a79-62e7-4f84-b605-56d388991c43', 5),
  ('a0000000-0000-0000-0000-000000000020', 'Monitoramento de Performance',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=f82ae2a3-374a-4adc-a8a9-0b31aa7317f2', 6),
  ('a0000000-0000-0000-0000-000000000020', 'Planejamento Estratégico — Luis Lobão',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=98c4210c-dcb8-4b88-a9fe-960a1c1fc692', 7);

-- ── Monitoria Semanal ────────────────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000021', 'Marketing na Prática — O Que Gera Resultado',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=9f59f9a9-c305-4f63-b311-cf3b453d9501', 0),
  ('a0000000-0000-0000-0000-000000000021', 'Planejamento Financeiro e Metas — 12 Meses com Acompanhamento',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=b5ee8c9f-df86-4e45-ade6-56a395253232', 1),
  ('a0000000-0000-0000-0000-000000000021', 'Gestão de Pessoas sem Dados — Impacto na Tomada de Decisão',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e14c5322-d2ad-48ae-8be8-ca3cf0c2b48f', 2),
  ('a0000000-0000-0000-0000-000000000021', 'Insight 360° da Venda — A Saúde Comercial do Seu Negócio',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=af6ff2a4-fe29-4c7d-aae6-b53cdce9497a', 3);

-- ── Vanguard | Bônus ─────────────────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000022', 'Bônus — Gabriel Valadares',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=408512da-9e7b-491d-9d60-03cda40f8836', 0),
  ('a0000000-0000-0000-0000-000000000022', 'Bônus — Vanguard Comercial 360° O Novo Jeito de Vender',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=4dc1c6f1-bdc9-4b8a-b9a4-d96af2032b5b', 1),
  ('a0000000-0000-0000-0000-000000000022', 'Bônus — Reforma Tributária à Vista (Jaqueline & Luíd)',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=ac37cd86-9652-4684-beb8-45f95a2e15f2', 2),
  ('a0000000-0000-0000-0000-000000000022', 'Bônus — Mapa da Mente (Perfil Comportamental)',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=e59e27da-49f0-428b-896e-919156a5b795', 3),
  ('a0000000-0000-0000-0000-000000000022', 'Bônus — Ellison Paiva',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=2e799ed1-e395-4f04-b1f1-243f88508ea2', 4),
  ('a0000000-0000-0000-0000-000000000022', 'Bônus — Como Transformar Clientes em Fãs',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=68f367e2-cf6c-4c42-b1cb-24ae5c69a0e9', 5),
  ('a0000000-0000-0000-0000-000000000022', 'Bônus — Aula com Luis Lobão',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=98c4210c-dcb8-4b88-a9fe-960a1c1fc692', 6);

-- ── AGAPE ────────────────────────────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000023', 'Como Identificar Problemas com o Fluxo de Caixa — 02/04/2025',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=cabab7b7-1b4d-419e-be72-85e32ed3511d', 0),
  ('a0000000-0000-0000-0000-000000000023', 'Caçadores de Clientes — 30/04/2025',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=50cc63e8-2313-45f3-98dc-3be9773abcb6', 1);

-- ── Falcon ───────────────────────────────────────────────────────
INSERT INTO trilha_aulas (module_id, title, panda_video_url, sort_order) VALUES
  ('a0000000-0000-0000-0000-000000000024', 'Falcon — Aula 01',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7578c37d-057e-438e-ad41-81b8b29ca8c9', 0),
  ('a0000000-0000-0000-0000-000000000024', 'Falcon — Aula 02',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=c2f4057c-80c5-40d4-b253-43533714eed6', 1),
  ('a0000000-0000-0000-0000-000000000024', 'Falcon — Aula 03',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=8e87ec9b-ed43-4098-a753-3d0f7dfcca23', 2),
  ('a0000000-0000-0000-0000-000000000024', 'Falcon — Aula 04',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=168b8f64-8911-4d77-b85c-c2a782934dc7', 3),
  ('a0000000-0000-0000-0000-000000000024', 'Falcon — Aula 05',
    'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=1e051239-aa9c-4e16-b21d-9bb1403052e0', 4);
