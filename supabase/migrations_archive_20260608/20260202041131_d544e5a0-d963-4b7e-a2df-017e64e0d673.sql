-- =====================================================
-- DIAGNÓSTICO DE VENDAS/COMERCIAL - ATUALIZAÇÃO COMPLETA
-- 63 perguntas Likert + campos de dados objetivos
-- =====================================================

-- 1. Desativar perguntas antigas do bloco vendas
UPDATE public.questions 
SET is_active = false, updated_at = now()
WHERE block_id = (SELECT id FROM public.blocks WHERE slug = 'vendas')
  AND is_active = true;

-- 2. Atualizar informações do bloco
UPDATE public.blocks 
SET 
  name = 'Diagnóstico de Vendas/Comercial',
  description = 'Avalia o nível de maturidade comercial, clareza de direção, capacidade de gerar demanda, previsibilidade de vendas e eficiência na conversão em faturamento.',
  updated_at = now()
WHERE slug = 'vendas';

-- 3. Inserir novas perguntas

-- =====================================================
-- BLOCO 1: DIREÇÃO & OBJETIVO COMERCIAL
-- =====================================================

INSERT INTO public.questions (block_id, text, description, input_type, order_index, is_required, config) VALUES
((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Temos uma meta clara de faturamento para os próximos 12 meses.',
 'Bloco 1: Direção & Objetivo Comercial',
 'likert', 1, true,
 '{"category": "1. Direção & Objetivo Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe uma meta clara de crescimento em relação ao último ano.',
 'Bloco 1: Direção & Objetivo Comercial',
 'likert', 2, true,
 '{"category": "1. Direção & Objetivo Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos quais produtos/serviços são estratégicos para crescer.',
 'Bloco 1: Direção & Objetivo Comercial',
 'likert', 3, true,
 '{"category": "1. Direção & Objetivo Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Se nada mudar, sabemos projetar onde estaremos em um ano.',
 'Bloco 1: Direção & Objetivo Comercial',
 'likert', 4, true,
 '{"category": "1. Direção & Objetivo Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 1
((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Faturamento médio mensal atual (R$)',
 'Dados objetivos - Bloco 1',
 'currency', 5, false,
 '{"category": "1. Direção & Objetivo Comercial - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Meta de faturamento anual (R$)',
 'Dados objetivos - Bloco 1',
 'currency', 6, false,
 '{"category": "1. Direção & Objetivo Comercial - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Meta de crescimento em relação ao último ano (%)',
 'Dados objetivos - Bloco 1',
 'percentage', 7, false,
 '{"category": "1. Direção & Objetivo Comercial - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Ticket médio (R$)',
 'Dados objetivos - Bloco 1',
 'currency', 8, false,
 '{"category": "1. Direção & Objetivo Comercial - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Top 3 produtos/serviços por faturamento',
 'Liste os 3 principais produtos ou serviços que mais geram faturamento',
 'list', 9, false,
 '{"category": "1. Direção & Objetivo Comercial - Dados", "maxItems": 3, "placeholder": "Produto/Serviço"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Principal foco de crescimento nos próximos 12 meses',
 'Dados objetivos - Bloco 1',
 'text', 10, false,
 '{"category": "1. Direção & Objetivo Comercial - Dados"}'::jsonb),

-- =====================================================
-- BLOCO 2: OFERTA, VALOR & QUALIDADE DA RECEITA
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Nossa proposta de valor é clara para o cliente.',
 'Bloco 2: Oferta, Valor & Qualidade da Receita',
 'likert', 11, true,
 '{"category": "2. Oferta, Valor & Qualidade da Receita", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos por que o cliente nos escolhe.',
 'Bloco 2: Oferta, Valor & Qualidade da Receita',
 'likert', 12, true,
 '{"category": "2. Oferta, Valor & Qualidade da Receita", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Temos ofertas recorrentes além de vendas pontuais.',
 'Bloco 2: Oferta, Valor & Qualidade da Receita',
 'likert', 13, true,
 '{"category": "2. Oferta, Valor & Qualidade da Receita", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Cross-sell e upsell acontecem de forma estruturada.',
 'Bloco 2: Oferta, Valor & Qualidade da Receita',
 'likert', 14, true,
 '{"category": "2. Oferta, Valor & Qualidade da Receita", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Vendemos com margem saudável.',
 'Bloco 2: Oferta, Valor & Qualidade da Receita',
 'likert', 15, true,
 '{"category": "2. Oferta, Valor & Qualidade da Receita", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Crescer não significa "vender pior".',
 'Bloco 2: Oferta, Valor & Qualidade da Receita',
 'likert', 16, true,
 '{"category": "2. Oferta, Valor & Qualidade da Receita", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O time entende o impacto do desconto no negócio.',
 'Bloco 2: Oferta, Valor & Qualidade da Receita',
 'likert', 17, true,
 '{"category": "2. Oferta, Valor & Qualidade da Receita", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 2
((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Margem média por produto/serviço (%)',
 'Dados objetivos - Bloco 2',
 'percentage', 18, false,
 '{"category": "2. Oferta, Valor & Qualidade - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 '% média de desconto praticado',
 'Dados objetivos - Bloco 2',
 'percentage', 19, false,
 '{"category": "2. Oferta, Valor & Qualidade - Dados"}'::jsonb),

-- =====================================================
-- BLOCO 3: FUNIL, PREVISIBILIDADE & CAPACIDADE
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Temos um funil de vendas definido e documentado.',
 'Bloco 3: Funil, Previsibilidade & Capacidade',
 'likert', 20, true,
 '{"category": "3. Funil, Previsibilidade & Capacidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Conhecemos as etapas exatas do funil.',
 'Bloco 3: Funil, Previsibilidade & Capacidade',
 'likert', 21, true,
 '{"category": "3. Funil, Previsibilidade & Capacidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos nossas taxas de conversão.',
 'Bloco 3: Funil, Previsibilidade & Capacidade',
 'likert', 22, true,
 '{"category": "3. Funil, Previsibilidade & Capacidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Conseguimos prever o faturamento do próximo mês com boa precisão.',
 'Bloco 3: Funil, Previsibilidade & Capacidade',
 'likert', 23, true,
 '{"category": "3. Funil, Previsibilidade & Capacidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O funil é acompanhado semanalmente.',
 'Bloco 3: Funil, Previsibilidade & Capacidade',
 'likert', 24, true,
 '{"category": "3. Funil, Previsibilidade & Capacidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Nosso volume de oportunidades é compatível com a capacidade do time.',
 'Bloco 3: Funil, Previsibilidade & Capacidade',
 'likert', 25, true,
 '{"category": "3. Funil, Previsibilidade & Capacidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos quantas vendas cada vendedor consegue fechar por mês com qualidade.',
 'Bloco 3: Funil, Previsibilidade & Capacidade',
 'likert', 26, true,
 '{"category": "3. Funil, Previsibilidade & Capacidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'A meta está alinhada com a capacidade real da operação.',
 'Bloco 3: Funil, Previsibilidade & Capacidade',
 'likert', 27, true,
 '{"category": "3. Funil, Previsibilidade & Capacidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 3
((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Etapas do funil hoje',
 'Liste as etapas atuais do seu funil de vendas',
 'funnel_stages', 28, false,
 '{"category": "3. Funil - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Leads por mês',
 'Quantidade média de leads gerados por mês',
 'number', 29, false,
 '{"category": "3. Funil - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Oportunidades por mês',
 'Quantidade média de oportunidades qualificadas por mês',
 'number', 30, false,
 '{"category": "3. Funil - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Vendas por mês',
 'Quantidade média de vendas fechadas por mês',
 'number', 31, false,
 '{"category": "3. Funil - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Conversão Lead → Venda (%)',
 'Taxa de conversão de lead para venda fechada',
 'percentage', 32, false,
 '{"category": "3. Funil - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Ciclo médio de vendas (dias)',
 'Tempo médio desde o primeiro contato até o fechamento',
 'number', 33, false,
 '{"category": "3. Funil - Dados", "suffix": "dias"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Previsão de faturamento para o próximo mês (R$)',
 'Forecast de faturamento',
 'currency', 34, false,
 '{"category": "3. Funil - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Em média, o forecast erra quantos %?',
 'Margem de erro do forecast',
 'percentage', 35, false,
 '{"category": "3. Funil - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Média de vendas por vendedor/mês',
 'Número médio de vendas fechadas por vendedor',
 'number', 36, false,
 '{"category": "3. Funil - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Capacidade máxima estimada por vendedor/mês',
 'Limite estimado de vendas por vendedor',
 'number', 37, false,
 '{"category": "3. Funil - Dados"}'::jsonb),

-- =====================================================
-- BLOCO 4: GERAÇÃO DE DEMANDA
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos exatamente de onde vêm nossos leads.',
 'Bloco 4: Geração de Demanda',
 'likert', 38, true,
 '{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Conhecemos qual canal gera mais vendas.',
 'Bloco 4: Geração de Demanda',
 'likert', 39, true,
 '{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Não dependemos de um único canal.',
 'Bloco 4: Geração de Demanda',
 'likert', 40, true,
 '{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Os leads chegam qualificados.',
 'Bloco 4: Geração de Demanda',
 'likert', 41, true,
 '{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O volume de leads sustenta nossas metas.',
 'Bloco 4: Geração de Demanda',
 'likert', 42, true,
 '{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos quanto custa gerar um cliente.',
 'Bloco 4: Geração de Demanda',
 'likert', 43, true,
 '{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Avaliamos a eficiência dos canais com base em retorno financeiro, não apenas volume.',
 'Bloco 4: Geração de Demanda',
 'likert', 44, true,
 '{"category": "4. Geração de Demanda", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 4
((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Top 3 canais de aquisição e % aproximada',
 'Liste os 3 principais canais e sua participação percentual',
 'channel_list', 45, false,
 '{"category": "4. Geração de Demanda - Dados", "maxItems": 3}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Canal que mais fecha vendas',
 'Principal canal de conversão',
 'text', 46, false,
 '{"category": "4. Geração de Demanda - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 '% aproximada de leads qualificados',
 'Percentual de leads que passam para oportunidade',
 'percentage', 47, false,
 '{"category": "4. Geração de Demanda - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Meta de leads/mês',
 'Meta mensal de geração de leads',
 'number', 48, false,
 '{"category": "4. Geração de Demanda - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Leads atuais/mês',
 'Volume atual de leads gerados por mês',
 'number', 49, false,
 '{"category": "4. Geração de Demanda - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'CAC médio (R$)',
 'Custo de aquisição de cliente',
 'currency', 50, false,
 '{"category": "4. Geração de Demanda - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Custo mensal em aquisição (marketing + vendas) (R$)',
 'Investimento total mensal em aquisição',
 'currency', 51, false,
 '{"category": "4. Geração de Demanda - Dados"}'::jsonb),

-- =====================================================
-- BLOCO 5: TIME DE VENDAS
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Cada vendedor possui meta clara.',
 'Bloco 5: Time de Vendas',
 'likert', 52, true,
 '{"category": "5. Time de Vendas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe especialização no time.',
 'Bloco 5: Time de Vendas',
 'likert', 53, true,
 '{"category": "5. Time de Vendas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O time suporta crescimento.',
 'Bloco 5: Time de Vendas',
 'likert', 54, true,
 '{"category": "5. Time de Vendas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe um playbook de vendas.',
 'Bloco 5: Time de Vendas',
 'likert', 55, true,
 '{"category": "5. Time de Vendas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Há gargalos claros de performance.',
 'Bloco 5: Time de Vendas',
 'likert', 56, true,
 '{"category": "5. Time de Vendas", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 6: GESTÃO & ROTINA COMERCIAL
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe rotina de reuniões comerciais.',
 'Bloco 6: Gestão & Rotina Comercial',
 'likert', 57, true,
 '{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O gestor acompanha indicadores.',
 'Bloco 6: Gestão & Rotina Comercial',
 'likert', 58, true,
 '{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existem metas intermediárias.',
 'Bloco 6: Gestão & Rotina Comercial',
 'likert', 59, true,
 '{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O CRM é usado estrategicamente.',
 'Bloco 6: Gestão & Rotina Comercial',
 'likert', 60, true,
 '{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O time recebe feedback estruturado.',
 'Bloco 6: Gestão & Rotina Comercial',
 'likert', 61, true,
 '{"category": "6. Gestão & Rotina Comercial", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 6
((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'CRM utilizado',
 'Nome do sistema de CRM',
 'text', 62, false,
 '{"category": "6. Gestão - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 '% aproximada do time que usa CRM diariamente',
 'Adoção do CRM pelo time',
 'percentage', 63, false,
 '{"category": "6. Gestão - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Relatórios usados com frequência',
 'Selecione os relatórios utilizados regularmente',
 'multi_choice', 64, false,
 '{"category": "6. Gestão - Dados", "options": ["Funil", "Conversão", "Ciclo", "Forecast", "Motivos de perda"]}'::jsonb),

-- =====================================================
-- BLOCO 7: EFICIÊNCIA, PERDAS & EXPERIÊNCIA DE COMPRA
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos por que perdemos vendas.',
 'Bloco 7: Eficiência, Perdas & Experiência de Compra',
 'likert', 65, true,
 '{"category": "7. Eficiência, Perdas & Experiência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe follow-up estruturado.',
 'Bloco 7: Eficiência, Perdas & Experiência de Compra',
 'likert', 66, true,
 '{"category": "7. Eficiência, Perdas & Experiência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O cliente entende o próximo passo.',
 'Bloco 7: Eficiência, Perdas & Experiência de Compra',
 'likert', 67, true,
 '{"category": "7. Eficiência, Perdas & Experiência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O preço não é a principal objeção.',
 'Bloco 7: Eficiência, Perdas & Experiência de Compra',
 'likert', 68, true,
 '{"category": "7. Eficiência, Perdas & Experiência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Poucas vendas se perdem por falta de retorno.',
 'Bloco 7: Eficiência, Perdas & Experiência de Compra',
 'likert', 69, true,
 '{"category": "7. Eficiência, Perdas & Experiência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O cliente sente clareza durante todo o processo de compra.',
 'Bloco 7: Eficiência, Perdas & Experiência de Compra',
 'likert', 70, true,
 '{"category": "7. Eficiência, Perdas & Experiência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe padrão de comunicação em cada etapa.',
 'Bloco 7: Eficiência, Perdas & Experiência de Compra',
 'likert', 71, true,
 '{"category": "7. Eficiência, Perdas & Experiência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'A jornada de compra é simples e sem fricções.',
 'Bloco 7: Eficiência, Perdas & Experiência de Compra',
 'likert', 72, true,
 '{"category": "7. Eficiência, Perdas & Experiência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 7
((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Top 5 motivos de perda',
 'Liste os principais motivos de perda de vendas em ordem de frequência',
 'list', 73, false,
 '{"category": "7. Eficiência - Dados", "maxItems": 5, "placeholder": "Motivo de perda"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 '% aproximada de leads sem retorno / no-show',
 'Taxa de leads que não respondem',
 'percentage', 74, false,
 '{"category": "7. Eficiência - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Tempo médio de 1º retorno ao lead',
 'Tempo até o primeiro contato com o lead',
 'text', 75, false,
 '{"category": "7. Eficiência - Dados", "placeholder": "Ex: 30 min, 2 horas"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'NPS de novos clientes (se houver)',
 'Net Promoter Score',
 'number', 76, false,
 '{"category": "7. Eficiência - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Principais reclamações no processo de compra',
 'Feedbacks negativos mais comuns',
 'text', 77, false,
 '{"category": "7. Eficiência - Dados"}'::jsonb),

-- =====================================================
-- BLOCO 8: PÓS-VENDA & RETENÇÃO
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O pós-venda é estruturado.',
 'Bloco 8: Pós-venda & Retenção',
 'likert', 78, true,
 '{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe acompanhamento do cliente.',
 'Bloco 8: Pós-venda & Retenção',
 'likert', 79, true,
 '{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Temos estratégia de recompra.',
 'Bloco 8: Pós-venda & Retenção',
 'likert', 80, true,
 '{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Clientes indicam novos clientes.',
 'Bloco 8: Pós-venda & Retenção',
 'likert', 81, true,
 '{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'A perda de clientes é controlada.',
 'Bloco 8: Pós-venda & Retenção',
 'likert', 82, true,
 '{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos quanto um cliente gera de valor ao longo do tempo.',
 'Bloco 8: Pós-venda & Retenção',
 'likert', 83, true,
 '{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Crescer significa aumentar o valor do cliente, não apenas a quantidade.',
 'Bloco 8: Pós-venda & Retenção',
 'likert', 84, true,
 '{"category": "8. Pós-venda & Retenção", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 8
((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Churn (perda de clientes) mensal ou anual (%)',
 'Taxa de perda de clientes',
 'percentage', 85, false,
 '{"category": "8. Pós-venda - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 '% aproximada de recompra (se aplicável)',
 'Taxa de clientes que compram novamente',
 'percentage', 86, false,
 '{"category": "8. Pós-venda - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 '% de vendas originadas por indicação',
 'Vendas por referral',
 'percentage', 87, false,
 '{"category": "8. Pós-venda - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'LTV médio estimado (R$)',
 'Lifetime Value do cliente',
 'currency', 88, false,
 '{"category": "8. Pós-venda - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Tempo médio de permanência do cliente',
 'Duração média do relacionamento',
 'text', 89, false,
 '{"category": "8. Pós-venda - Dados", "placeholder": "Ex: 12 meses, 3 anos"}'::jsonb),

-- =====================================================
-- BLOCO 9: MATURIDADE & FUTURO
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Temos visão clara de onde queremos chegar.',
 'Bloco 9: Maturidade & Futuro',
 'likert', 90, true,
 '{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Conhecemos nossos riscos.',
 'Bloco 9: Maturidade & Futuro',
 'likert', 91, true,
 '{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos nossas alavancas de crescimento.',
 'Bloco 9: Maturidade & Futuro',
 'likert', 92, true,
 '{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O processo precisa mudar agora.',
 'Bloco 9: Maturidade & Futuro',
 'likert', 93, true,
 '{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Sabemos projetar nosso futuro atual.',
 'Bloco 9: Maturidade & Futuro',
 'likert', 94, true,
 '{"category": "9. Maturidade & Futuro", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 10: ESTRUTURA DO DEPARTAMENTO COMERCIAL
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe hoje um departamento comercial formalmente estruturado?',
 'Bloco 10: Estrutura do Departamento Comercial',
 'yes_no', 95, true,
 '{"category": "10. Estrutura do Departamento"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Quantas pessoas atuam diretamente no comercial? (Prospecção/SDR)',
 'Bloco 10: Estrutura do Departamento Comercial',
 'number', 96, false,
 '{"category": "10. Estrutura - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Quantas pessoas atuam diretamente no comercial? (Vendas/Atendimento)',
 'Bloco 10: Estrutura do Departamento Comercial',
 'number', 97, false,
 '{"category": "10. Estrutura - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Quantas pessoas atuam diretamente no comercial? (Pós-venda/CS)',
 'Bloco 10: Estrutura do Departamento Comercial',
 'number', 98, false,
 '{"category": "10. Estrutura - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Quantas pessoas atuam diretamente no comercial? (Gestão)',
 'Bloco 10: Estrutura do Departamento Comercial',
 'number', 99, false,
 '{"category": "10. Estrutura - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe um responsável direto pela área comercial?',
 'Bloco 10: Estrutura do Departamento Comercial',
 'yes_no_explain', 100, false,
 '{"category": "10. Estrutura - Dados", "yesLabel": "Sim", "noLabel": "Não – a gestão é informal ou dividida", "explainPlaceholder": "Cargo do responsável"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'As funções dentro do comercial são claras e bem definidas.',
 'Bloco 10: Estrutura do Departamento Comercial',
 'likert', 101, true,
 '{"category": "10. Estrutura do Departamento", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Cada pessoa sabe exatamente seu papel no processo de vendas.',
 'Bloco 10: Estrutura do Departamento Comercial',
 'likert', 102, true,
 '{"category": "10. Estrutura do Departamento", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Existe hierarquia e fluxo de decisão definidos.',
 'Bloco 10: Estrutura do Departamento Comercial',
 'likert', 103, true,
 '{"category": "10. Estrutura do Departamento", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O time sabe a quem recorrer em caso de dúvida ou travamento.',
 'Bloco 10: Estrutura do Departamento Comercial',
 'likert', 104, true,
 '{"category": "10. Estrutura do Departamento", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'A estrutura atual comporta crescimento sem sobrecarga.',
 'Bloco 10: Estrutura do Departamento Comercial',
 'likert', 105, true,
 '{"category": "10. Estrutura do Departamento", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'Novas pessoas conseguem ser integradas com facilidade.',
 'Bloco 10: Estrutura do Departamento Comercial',
 'likert', 106, true,
 '{"category": "10. Estrutura do Departamento", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'vendas'),
 'O conhecimento comercial está documentado, não apenas "na cabeça" das pessoas.',
 'Bloco 10: Estrutura do Departamento Comercial',
 'likert', 107, true,
 '{"category": "10. Estrutura do Departamento", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb);