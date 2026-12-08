-- ============================================================================
-- Trilhas: strip trailing underscore fill-in-the-blank lines from question text
-- Finanças M01 → "Conceitos Básicos — Conciliação Bancária" → question at order_index=4
-- ============================================================================

UPDATE public.trilhas_questions
SET text = 'Explique por que a conciliação bancária é importante para o controle financeiro de uma empresa.'
WHERE aula_id = (
    SELECT id FROM public.trilha_aulas
    WHERE module_id = 'a0000000-0000-0000-0000-000000000003'
      AND sort_order = 3
    LIMIT 1
  )
  AND order_index = 4;
