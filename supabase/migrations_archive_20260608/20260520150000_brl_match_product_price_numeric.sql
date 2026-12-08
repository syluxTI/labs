-- Troca o campo de preço do produto de TEXT livre pra NUMERIC, igual o padrão
-- do Maestro (BrlCurrencyInput + projected_annual_revenue NUMERIC).
--
-- Motivação: price_text aceitava qualquer texto ("Sob consulta", "R$ 1.500/mês"),
-- o que misturava o conceito de "preço do produto" com decoração. Agora preço
-- é só número — quem quer dizer "Sob consulta" deixa em branco.

-- 1) Coluna nova.
ALTER TABLE public.match_vanguard_profile_products
  ADD COLUMN price NUMERIC;

COMMENT ON COLUMN public.match_vanguard_profile_products.price IS
  'Preço do produto em BRL (inteiro, sem centavos — segue padrão do Maestro). Null quando o cliente prefere não publicar preço fixo.';

-- 2) Backfill: extrai apenas os dígitos de price_text. Os valores existentes
--    em produção têm decoração tipo "Pedido mínimo R$ 5.000" / "A partir de
--    R$ 12.000/mês". A regex tira tudo que não é dígito e converte. Se sobrar
--    string vazia (nenhum dígito), fica NULL.
UPDATE public.match_vanguard_profile_products
SET price = CASE
  WHEN regexp_replace(coalesce(price_text, ''), '[^0-9]', '', 'g') = '' THEN NULL
  ELSE regexp_replace(price_text, '[^0-9]', '', 'g')::NUMERIC
END
WHERE price_text IS NOT NULL;

-- 3) Dropa a coluna antiga. O CHECK constraint vai junto.
ALTER TABLE public.match_vanguard_profile_products
  DROP COLUMN price_text;
