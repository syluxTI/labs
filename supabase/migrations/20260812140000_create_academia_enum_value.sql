-- Academia do Gestor — passo 1/4: valor no enum de produtos.
--
-- Este ALTER TYPE fica SOZINHO neste arquivo de propósito. O Postgres proíbe
-- *usar* um valor de enum na mesma transação que o criou, e o supabase CLI
-- aplica cada arquivo de migração numa transação. Juntar isto com o schema ou
-- com o wiring faria o `supabase db reset` estourar:
--   unsafe use of new value "academia" of enum type product_name
--
-- Mesmo motivo documentado em 20260617120000_create_salus_enum_value.sql.

ALTER TYPE "public"."product_name" ADD VALUE IF NOT EXISTS 'academia';
