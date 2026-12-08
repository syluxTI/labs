-- ============================================================================
-- BRL Labs — Visibilidade global de produtos
-- ============================================================================
-- Switch master por produto: quando is_enabled=false, o produto desaparece
-- de /produtos pra clientes e a URL direta redireciona pra /produtos.
-- Staff (admin/cs/consultant/...) bypassa pra não se trancar fora; admin
-- gerencia em /vanguard/configuracoes.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS shared.product_visibility (
  product_name text PRIMARY KEY,
  is_enabled   boolean NOT NULL DEFAULT true,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

-- Touch updated_at em qualquer UPDATE
CREATE OR REPLACE FUNCTION shared.touch_product_visibility_updated()
RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_product_visibility_updated
  ON shared.product_visibility;
CREATE TRIGGER trg_product_visibility_updated
  BEFORE UPDATE ON shared.product_visibility
  FOR EACH ROW EXECUTE FUNCTION shared.touch_product_visibility_updated();

ALTER TABLE shared.product_visibility ENABLE ROW LEVEL SECURITY;

-- Qualquer authenticated lê (precisa pra esconder na UI)
CREATE POLICY "Anyone authenticated reads product visibility"
  ON shared.product_visibility FOR SELECT TO authenticated
  USING (true);

-- Só admin escreve
CREATE POLICY "Admin manages product visibility"
  ON shared.product_visibility FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

GRANT ALL ON shared.product_visibility TO authenticated, service_role;

-- Seed dos 5 produtos atuais (todos habilitados)
INSERT INTO shared.product_visibility (product_name, is_enabled) VALUES
  ('vanguard', true),
  ('maestro',  true),
  ('core',     true),
  ('atlas',    true),
  ('match',    true)
ON CONFLICT (product_name) DO NOTHING;

COMMIT;
