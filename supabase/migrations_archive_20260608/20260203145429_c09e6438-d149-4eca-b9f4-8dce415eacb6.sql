-- Atualizar o config das perguntas de Vendas para incluir block_name
-- Baseado no category, extraímos o nome (removendo o número inicial)

UPDATE questions
SET config = config || jsonb_build_object(
  'block_name', 
  CASE 
    WHEN config->>'category' LIKE '1. %' THEN 'Direção & Objetivo Comercial'
    WHEN config->>'category' LIKE '2. %' THEN 'Proposta de Valor'
    WHEN config->>'category' LIKE '3. %' THEN 'Funil & Previsibilidade'
    WHEN config->>'category' LIKE '4. %' THEN 'Geração de Demanda'
    WHEN config->>'category' LIKE '5. %' THEN 'Time de Vendas'
    WHEN config->>'category' LIKE '6. %' THEN 'Gestão & Rotina Comercial'
    WHEN config->>'category' LIKE '7. %' THEN 'Eficiência & Experiência de Compra'
    WHEN config->>'category' LIKE '8. %' THEN 'Pós-venda & Retenção'
    WHEN config->>'category' LIKE '9. %' THEN 'Maturidade & Futuro'
    WHEN config->>'category' LIKE '10. %' THEN 'Estrutura Comercial'
    ELSE config->>'category'
  END
)
WHERE block_id = 'b0000000-0000-0000-0000-000000000004';