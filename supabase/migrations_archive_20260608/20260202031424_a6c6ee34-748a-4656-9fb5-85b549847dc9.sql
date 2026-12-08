-- =============================================
-- DIAGNÓSTICO DE MARKETING COMPLETO
-- 10 blocos, 88 perguntas (Likert + dados objetivos)
-- =============================================

-- 1. Inserir o diagnóstico principal
INSERT INTO public.diagnostics (id, slug, name, description, version, is_active, config)
VALUES (
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'marketing',
  'Diagnóstico de Marketing',
  'Avalia clareza estratégica, capacidade de gerar demanda qualificada, posicionamento de marca, integração com vendas e eficiência na transformação de atenção em crescimento sustentável.',
  '1.0',
  true,
  jsonb_build_object(
    'cor', 'from-pink-500 to-rose-600',
    'subtitulo', 'Maturidade, Posicionamento & Geração de Demanda',
    'instrucoes', 'Use a escala de 1-5 para responder cada afirmação. Este diagnóstico não mede esforço, mede estrutura.'
  )
);

-- =============================================
-- BLOCO 1: DIREÇÃO ESTRATÉGICA
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_direcao',
  'Direção Estratégica de Marketing',
  'Clareza de objetivos e alinhamento ao crescimento',
  'Target',
  1,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111110101', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01', 'Existe um objetivo claro de marketing alinhado ao crescimento do negócio.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111110102', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01', 'O marketing sabe exatamente qual resultado precisa gerar.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111110103', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01', 'Existe clareza entre branding, performance e geração de receita.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111110104', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01', 'As ações de marketing seguem uma estratégia — não apenas ideias pontuais.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111110105', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01', 'Sabemos o papel do marketing nos próximos 12 meses.', 'escala', true, 5, 1.0, '{}'),
('11111111-1111-4111-8111-111111110106', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01', 'Qual é o objetivo principal do marketing hoje?', 'texto', true, 6, 0, '{"placeholder": "Ex: Gerar leads qualificados, fortalecer marca, lançar produto..."}'),
('11111111-1111-4111-8111-111111110107', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01', 'Qual é a meta principal do marketing?', 'escolha_unica', true, 7, 0, '{"opcoes": ["Leads", "MQLs", "Vendas diretas", "Redução de CAC", "Awareness/Marca", "Outro"]}'),
('11111111-1111-4111-8111-111111110108', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01', 'Qual horizonte estratégico é analisado atualmente?', 'escolha_unica', true, 8, 0, '{"opcoes": ["3 meses", "6 meses", "12 meses", "Sem horizonte definido"]}');

-- =============================================
-- BLOCO 2: POSICIONAMENTO & MARCA
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_posicionamento',
  'Posicionamento, Marca & Proposta de Valor',
  'Clareza de diferenciação e percepção de mercado',
  'Award',
  2,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111110201', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'Nossa proposta de valor é clara e diferenciada.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111110202', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'O público entende rapidamente o que fazemos.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111110203', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'A marca transmite autoridade e confiança.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111110204', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'Existe coerência entre discurso, identidade visual e entrega.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111110205', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'O marketing fortalece o valor percebido — não apenas gera leads.', 'escala', true, 5, 1.0, '{}'),
('11111111-1111-4111-8111-111111110206', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'Sabemos para quem não queremos vender.', 'escala', true, 6, 1.0, '{}'),
('11111111-1111-4111-8111-111111110207', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'O posicionamento é consistente em todos os canais.', 'escala', true, 7, 1.0, '{}'),
('11111111-1111-4111-8111-111111110208', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'Qual é o público-alvo principal?', 'texto', true, 8, 0, '{"placeholder": "Descreva seu público principal..."}'),
('11111111-1111-4111-8111-111111110209', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'O ICP (Ideal Customer Profile) está definido?', 'sim_nao', true, 9, 0, '{}'),
('11111111-1111-4111-8111-111111110210', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02', 'Qual é o diferencial competitivo percebido pelo cliente?', 'texto', true, 10, 0, '{"placeholder": "O que o cliente vê como seu diferencial..."}');

-- =============================================
-- BLOCO 3: AQUISIÇÃO & CANAIS
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_canais',
  'Estratégia de Aquisição & Canais',
  'Diversificação, priorização e eficiência de canais',
  'Share2',
  3,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111110301', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03', 'Sabemos exatamente quais canais usamos.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111110302', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03', 'Conhecemos o papel de cada canal no funil.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111110303', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03', 'Não dependemos de um único canal.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111110304', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03', 'Os canais são escolhidos por retorno, não por tendência.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111110305', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03', 'Existe priorização clara de canais.', 'escala', true, 5, 1.0, '{}'),
('11111111-1111-4111-8111-111111110306', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03', 'Testes e otimizações fazem parte da rotina.', 'escala', true, 6, 1.0, '{}'),
('11111111-1111-4111-8111-111111110307', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03', 'Sabemos quais canais escalam e quais não.', 'escala', true, 7, 1.0, '{}'),
('11111111-1111-4111-8111-111111110308', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03', 'Quais são os Top 3 canais de aquisição e suas % aproximadas?', 'lista', true, 8, 0, '{"placeholder": "Ex: Google Ads (40%)", "ajuda": "Informe cada canal com seu percentual aproximado"}'),
('11111111-1111-4111-8111-111111110309', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03', 'Qual é o canal principal de geração de vendas?', 'texto', true, 9, 0, '{"placeholder": "Ex: Indicação, Google Ads, Instagram..."}');

-- =============================================
-- BLOCO 4: GERAÇÃO DE DEMANDA
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_demanda',
  'Geração de Demanda & Qualificação',
  'Volume, qualidade e alinhamento com vendas',
  'Users',
  4,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111110401', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'O marketing gera leads de forma consistente.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111110402', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'Existe definição clara do que é um lead qualificado.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111110403', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'O marketing entende o impacto da qualidade do lead em vendas.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111110404', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'Leads chegam com expectativa correta.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111110405', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'O volume de leads sustenta o crescimento esperado.', 'escala', true, 5, 1.0, '{}'),
('11111111-1111-4111-8111-111111110406', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'Existe alinhamento entre marketing e vendas sobre qualidade.', 'escala', true, 6, 1.0, '{}'),
('11111111-1111-4111-8111-111111110407', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'O marketing responde por parte do resultado comercial.', 'escala', true, 7, 1.0, '{}'),
('11111111-1111-4111-8111-111111110408', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'Quantos leads são gerados por mês?', 'numero', true, 8, 0, '{"placeholder": "0", "sufixo": "leads/mês"}'),
('11111111-1111-4111-8111-111111110409', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'Qual % dos leads são qualificados?', 'percentual', true, 9, 0, '{"placeholder": "0%"}'),
('11111111-1111-4111-8111-111111110410', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'Qual é a meta de leads por mês?', 'numero', false, 10, 0, '{"placeholder": "0", "sufixo": "leads/mês"}'),
('11111111-1111-4111-8111-111111110411', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04', 'Qual é a taxa de conversão Lead → Venda?', 'percentual', true, 11, 0, '{"placeholder": "0%"}');

-- =============================================
-- BLOCO 5: CONTEÚDO & AUTORIDADE
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_conteudo',
  'Conteúdo, Comunicação & Autoridade',
  'Linha editorial, consistência e impacto',
  'FileText',
  5,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111110501', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05', 'Existe uma linha editorial definida.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111110502', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05', 'O conteúdo reforça posicionamento e autoridade.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111110503', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05', 'Sabemos por que produzimos cada tipo de conteúdo.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111110504', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05', 'Existe consistência de publicação.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111110505', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05', 'Conteúdo gera conversas, não apenas alcance.', 'escala', true, 5, 1.0, '{}'),
('11111111-1111-4111-8111-111111110506', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05', 'A comunicação educa o mercado.', 'escala', true, 6, 1.0, '{}'),
('11111111-1111-4111-8111-111111110507', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05', 'O marketing não depende apenas de anúncios.', 'escala', true, 7, 1.0, '{}'),
('11111111-1111-4111-8111-111111110508', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05', 'Quais são os principais formatos de conteúdo utilizados?', 'escolha_multipla', true, 8, 0, '{"opcoes": ["Posts em redes sociais", "Blog/Artigos", "Vídeos (YouTube/Reels)", "Podcasts", "E-books/Whitepapers", "Webinars/Lives", "Newsletter", "Cases de sucesso", "Outro"]}'),
('11111111-1111-4111-8111-111111110509', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c05', 'Qual é a frequência média de publicação?', 'escolha_unica', true, 9, 0, '{"opcoes": ["Diária", "3-5x por semana", "1-2x por semana", "Quinzenal", "Mensal", "Esporádica/Sem padrão"]}');

-- =============================================
-- BLOCO 6: PERFORMANCE & MÉTRICAS
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_performance',
  'Performance, Dados & Métricas',
  'Clareza de métricas e tomada de decisão baseada em dados',
  'BarChart3',
  6,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111110601', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06', 'Métricas relevantes estão claras.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111110602', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06', 'O marketing é acompanhado por dados.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111110603', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06', 'Sabemos o custo real de gerar um cliente.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111110604', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06', 'Decisões são tomadas com base em números.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111110605', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06', 'Resultados são analisados com regularidade.', 'escala', true, 5, 1.0, '{}'),
('11111111-1111-4111-8111-111111110606', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06', 'Métricas de vaidade não guiam decisões.', 'escala', true, 6, 1.0, '{}'),
('11111111-1111-4111-8111-111111110607', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06', 'Qual é o CAC médio (Custo de Aquisição de Cliente)?', 'moeda', false, 7, 0, '{"placeholder": "R$ 0", "ajuda": "Se não souber, deixe em branco"}'),
('11111111-1111-4111-8111-111111110608', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06', 'Qual é o investimento mensal em marketing?', 'moeda', true, 8, 0, '{"placeholder": "R$ 0"}'),
('11111111-1111-4111-8111-111111110609', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c06', 'Qual é o ROI estimado do marketing?', 'texto', false, 9, 0, '{"placeholder": "Ex: 3x, 5x, não mensuramos...", "ajuda": "Retorno sobre o investimento em marketing"}');

-- =============================================
-- BLOCO 7: INTEGRAÇÃO MARKETING & VENDAS
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_integracao',
  'Integração Marketing & Vendas',
  'Alinhamento, SLA e feedback entre áreas',
  'Handshake',
  7,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111110701', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07', 'Marketing e vendas possuem metas conectadas.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111110702', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07', 'Existe SLA entre marketing e vendas.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111110703', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07', 'O feedback de vendas retorna ao marketing.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111110704', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07', 'Ajustes são feitos com base no desempenho comercial.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111110705', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07', 'Existe clareza de responsabilidade entre as áreas.', 'escala', true, 5, 1.0, '{}'),
('11111111-1111-4111-8111-111111110706', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07', 'Existe SLA formal entre marketing e vendas?', 'sim_nao', true, 6, 0, '{}'),
('11111111-1111-4111-8111-111111110707', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c07', 'Qual é a frequência de alinhamento entre marketing e vendas?', 'escolha_unica', true, 7, 0, '{"opcoes": ["Diária", "Semanal", "Quinzenal", "Mensal", "Esporádica", "Não existe"]}');

-- =============================================
-- BLOCO 8: TIME & EXECUÇÃO
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_time',
  'Time, Processos & Execução',
  'Estrutura, papéis e capacidade operacional',
  'UsersRound',
  8,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111110801', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'Existe um time de marketing definido.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111110802', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'Papéis e responsabilidades são claros.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111110803', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'Processos estão documentados.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111110804', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'A operação não depende de pessoas-chave.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111110805', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'O time consegue sustentar crescimento.', 'escala', true, 5, 1.0, '{}'),
('11111111-1111-4111-8111-111111110806', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'Existe liderança clara no marketing.', 'escala', true, 6, 1.0, '{}'),
('11111111-1111-4111-8111-111111110807', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'Quantas pessoas atuam em Estratégia de Marketing?', 'numero', true, 7, 0, '{"placeholder": "0", "sufixo": "pessoa(s)"}'),
('11111111-1111-4111-8111-111111110808', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'Quantas pessoas atuam em Conteúdo?', 'numero', true, 8, 0, '{"placeholder": "0", "sufixo": "pessoa(s)"}'),
('11111111-1111-4111-8111-111111110809', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'Quantas pessoas atuam em Tráfego/Performance?', 'numero', true, 9, 0, '{"placeholder": "0", "sufixo": "pessoa(s)"}'),
('11111111-1111-4111-8111-111111110810', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'Quantas pessoas atuam em Design?', 'numero', true, 10, 0, '{"placeholder": "0", "sufixo": "pessoa(s)"}'),
('11111111-1111-4111-8111-111111110811', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c08', 'Quantas pessoas atuam em Gestão de Marketing?', 'numero', true, 11, 0, '{"placeholder": "0", "sufixo": "pessoa(s)"}');

-- =============================================
-- BLOCO 9: EFICIÊNCIA & ESCALA
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c09',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_escala',
  'Eficiência, Escala & Sustentabilidade',
  'Capacidade de crescer sem aumentar o caos',
  'TrendingUp',
  9,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111110901', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c09', 'O marketing é escalável.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111110902', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c09', 'Crescer não aumenta o caos operacional.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111110903', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c09', 'Sabemos onde estão os gargalos.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111110904', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c09', 'O marketing suporta o crescimento do negócio.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111110905', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c09', 'Existe clareza do próximo nível.', 'escala', true, 5, 1.0, '{}');

-- =============================================
-- BLOCO 10: MATURIDADE & FUTURO
-- =============================================
INSERT INTO public.blocks (id, diagnostic_id, slug, name, description, icon, order_index, weight, is_active)
VALUES (
  'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c10',
  'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  'mkt_maturidade',
  'Maturidade & Futuro do Marketing',
  'Visão de evolução e urgência estratégica',
  'Rocket',
  10,
  1.0,
  true
);

INSERT INTO public.questions (id, block_id, text, input_type, is_required, order_index, weight, config) VALUES
('11111111-1111-4111-8111-111111111001', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c10', 'Temos visão clara do marketing que precisamos construir.', 'escala', true, 1, 1.0, '{}'),
('11111111-1111-4111-8111-111111111002', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c10', 'Sabemos o que precisa mudar agora.', 'escala', true, 2, 1.0, '{}'),
('11111111-1111-4111-8111-111111111003', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c10', 'Conhecemos nossas alavancas de crescimento.', 'escala', true, 3, 1.0, '{}'),
('11111111-1111-4111-8111-111111111004', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c10', 'O marketing está no nível exigido pelo negócio.', 'escala', true, 4, 1.0, '{}'),
('11111111-1111-4111-8111-111111111005', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c10', 'Existe urgência estratégica.', 'escala', true, 5, 1.0, '{}');