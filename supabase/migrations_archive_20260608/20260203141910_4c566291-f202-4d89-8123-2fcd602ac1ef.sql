-- Atualizar block_name para cada categoria do pilar Financeiro
UPDATE questions SET config = jsonb_set(COALESCE(config::jsonb, '{}'::jsonb), '{block_name}', '"Estrutura Financeira e Controles"')
WHERE block_id = 'b0000000-0000-0000-0000-000000000003' AND config->>'category' = 'estrutura_controles';

UPDATE questions SET config = jsonb_set(COALESCE(config::jsonb, '{}'::jsonb), '{block_name}', '"Faturamento e Receitas"')
WHERE block_id = 'b0000000-0000-0000-0000-000000000003' AND config->>'category' = 'faturamento_receitas';

UPDATE questions SET config = jsonb_set(COALESCE(config::jsonb, '{}'::jsonb), '{block_name}', '"Custos e Despesas"')
WHERE block_id = 'b0000000-0000-0000-0000-000000000003' AND config->>'category' = 'custos_despesas';

UPDATE questions SET config = jsonb_set(COALESCE(config::jsonb, '{}'::jsonb), '{block_name}', '"Fluxo de Caixa e Capital de Giro"')
WHERE block_id = 'b0000000-0000-0000-0000-000000000003' AND config->>'category' = 'fluxo_caixa';

UPDATE questions SET config = jsonb_set(COALESCE(config::jsonb, '{}'::jsonb), '{block_name}', '"Endividamento e Obrigações"')
WHERE block_id = 'b0000000-0000-0000-0000-000000000003' AND config->>'category' = 'endividamento';

UPDATE questions SET config = jsonb_set(COALESCE(config::jsonb, '{}'::jsonb), '{block_name}', '"Rentabilidade e Precificação"')
WHERE block_id = 'b0000000-0000-0000-0000-000000000003' AND config->>'category' = 'rentabilidade';

UPDATE questions SET config = jsonb_set(COALESCE(config::jsonb, '{}'::jsonb), '{block_name}', '"Planejamento e Estratégia Financeira"')
WHERE block_id = 'b0000000-0000-0000-0000-000000000003' AND config->>'category' = 'planejamento';

UPDATE questions SET config = jsonb_set(COALESCE(config::jsonb, '{}'::jsonb), '{block_name}', '"Crescimento e Futuro"')
WHERE block_id = 'b0000000-0000-0000-0000-000000000003' AND config->>'category' = 'crescimento';

-- Também atualizar perguntas sem categoria (primeiras 6 perguntas de perfil)
UPDATE questions SET config = jsonb_set(COALESCE(config::jsonb, '{}'::jsonb), '{block_name}', '"Perfil Financeiro"')
WHERE block_id = 'b0000000-0000-0000-0000-000000000003' AND (config->>'category' IS NULL);