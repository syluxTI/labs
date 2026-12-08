-- ============================================================================
-- Trilhas: convert two-part question (a/b) to textarea_multi
-- Finanças M01 → "Introdução à Gestão Financeira" → question at order_index=2
-- ============================================================================

UPDATE public.trilhas_questions
SET
  input_type = 'textarea_multi',
  text = 'Uma empresa teve R$ 50.000 em vendas no mês, mas recebeu apenas R$ 20.000 nesse período.',
  config = jsonb_build_object(
    'parts', jsonb_build_array(
      jsonb_build_object(
        'key',      'a',
        'label',    'a)',
        'question', 'Qual é o resultado de caixa?',
        'answer',   'Resultado de caixa: R$ 20.000 (valor efetivamente recebido).'
      ),
      jsonb_build_object(
        'key',      'b',
        'label',    'b)',
        'question', 'Esse valor representa o lucro da empresa? Justifique.',
        'answer',   'Não necessariamente representa o lucro, pois o lucro considera receitas e despesas geradas no período, independentemente do recebimento.'
      )
    )
  )
WHERE aula_id = (
    SELECT id FROM public.trilha_aulas
    WHERE module_id = 'a0000000-0000-0000-0000-000000000003'
      AND sort_order = 0
    LIMIT 1
  )
  AND order_index = 2;
