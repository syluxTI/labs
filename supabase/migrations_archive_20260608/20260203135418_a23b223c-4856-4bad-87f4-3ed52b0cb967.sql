-- Ajustar order_index dos pilares principais para a ordem correta:
-- 1. Gestão de Pessoas
-- 2. Financeiro
-- 3. Vendas/Comercial
-- 4. Processos
-- 5. Marketing (todos os sub-blocos começando em 50+)

-- Pilar 1: Gestão de Pessoas
UPDATE blocks SET order_index = 1 WHERE slug = 'pessoas';

-- Pilar 2: Financeiro
UPDATE blocks SET order_index = 2 WHERE slug = 'financeiro';

-- Pilar 3: Vendas/Comercial
UPDATE blocks SET order_index = 3 WHERE slug = 'vendas';

-- Pilar 4: Processos
UPDATE blocks SET order_index = 4 WHERE slug = 'processos';

-- Pilar 5: Marketing (sub-blocos mantendo ordem interna, começando em 50)
UPDATE blocks SET order_index = 51 WHERE slug = 'mkt_direcao';
UPDATE blocks SET order_index = 52 WHERE slug = 'mkt_posicionamento';
UPDATE blocks SET order_index = 53 WHERE slug = 'mkt_canais';
UPDATE blocks SET order_index = 54 WHERE slug = 'mkt_demanda';
UPDATE blocks SET order_index = 55 WHERE slug = 'mkt_conteudo';
UPDATE blocks SET order_index = 56 WHERE slug = 'mkt_performance';
UPDATE blocks SET order_index = 57 WHERE slug = 'mkt_integracao';
UPDATE blocks SET order_index = 58 WHERE slug = 'mkt_time';
UPDATE blocks SET order_index = 59 WHERE slug = 'mkt_escala';
UPDATE blocks SET order_index = 60 WHERE slug = 'mkt_maturidade';