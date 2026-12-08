-- Adicionar a última pergunta do bloco Crescimento (8.4)
INSERT INTO questions (block_id, text, input_type, order_index, config, is_required)
VALUES (
  'b0000000-0000-0000-0000-000000000003',
  'Existe um investimento financeiro na equipe para mudança de mentalidade nos objetivos futuros?',
  'yes_no',
  35,
  '{"category": "crescimento"}'::jsonb,
  true
)
ON CONFLICT DO NOTHING;