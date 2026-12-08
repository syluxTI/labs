-- =========================================================================
-- Programas (bundles): uma venda libera N produtos
--
-- O checkout nasceu vendendo UM produto: shared.checkout_offers carrega um
-- `product` + um `plan_id`, e o webhook concede exatamente um entitlement.
-- Só que a BRL não vende produto avulso — vende PROGRAMA:
--
--   VANGUARD  →  vanguard + match
--   IRON      →  core + match + maestro (pro)
--
-- Esse mapa já existia no código, cravado à mão dentro de
-- `supabase/functions/onboarding-form-submit/index.ts` (PRODUCTS_BY_CONTRACT),
-- usado quando o contrato é assinado. Vender o mesmo programa pelo checkout
-- exigiria copiar o mapa para uma segunda função — e a partir daí "o que o IRON
-- libera" passaria a ter duas respostas que podem divergir em silêncio.
--
-- Então o mapa vira DADO, numa tabela só, lida pelos dois caminhos:
--
--   product_bundles       — o programa vendável (id textual: 'iron', 'vanguard')
--   product_bundle_items  — os produtos que ele libera, um plano por produto
--
-- O id é TEXTO e não UUID de propósito: o extrator de contrato
-- (clicksign-extract-contract) já classifica o PDF como 'iron' | 'vanguard', e
-- um id textual deixa aquele caminho consultar direto, sem tabela de-para.
--
-- checkout_offers ganha `bundle_id`. Oferta passa a ser XOR: ou vende um
-- produto único (product + plan_id, como hoje), ou vende um programa
-- (bundle_id). Nunca os dois, nunca nenhum — a CHECK abaixo garante, porque
-- uma oferta que não sabe o que libera é uma cobrança sem entrega.
-- =========================================================================


-- 1. product_bundles ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS shared.product_bundles (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE shared.product_bundles IS
  'Programas vendáveis da BRL (IRON, Vanguard). Fonte única do que cada programa libera — lida tanto pelo checkout (pagarme-webhook) quanto pela assinatura de contrato (onboarding-form-submit).';

COMMENT ON COLUMN shared.product_bundles.id IS
  'Id textual (iron, vanguard). Casa com o `produto` que o clicksign-extract-contract deduz do PDF, o que dispensa uma tabela de-para naquele caminho.';

DROP TRIGGER IF EXISTS product_bundles_set_updated_at ON shared.product_bundles;
CREATE TRIGGER product_bundles_set_updated_at
  BEFORE UPDATE ON shared.product_bundles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- 2. product_bundle_items ----------------------------------------------------
-- A PK (bundle_id, product) é regra de negócio, não conveniência: o gate real é
-- shared.company_entitlements, único por (company_id, product). Dois planos do
-- mesmo produto no mesmo programa colidiriam lá — um sobrescreveria o outro,
-- e qual venceria dependeria da ordem de iteração. Aqui isso é impossível.

CREATE TABLE IF NOT EXISTS shared.product_bundle_items (
  bundle_id  TEXT NOT NULL REFERENCES shared.product_bundles(id) ON DELETE CASCADE,
  product    public.product_name NOT NULL,
  plan_id    TEXT NOT NULL REFERENCES shared.product_plans(id),
  -- Só ordena a exibição ("este programa inclui…"). Não afeta a concessão.
  sort_order INTEGER NOT NULL DEFAULT 0,

  PRIMARY KEY (bundle_id, product)
);

COMMENT ON TABLE shared.product_bundle_items IS
  'Produtos que cada programa libera. Um plano por produto — a PK impede duas linhas do mesmo produto, que colidiriam no upsert de company_entitlements.';

-- FK sempre indexada.
CREATE INDEX IF NOT EXISTS product_bundle_items_plan_idx
  ON shared.product_bundle_items (plan_id);

-- Coerência entre o produto declarado e o produto do plano. Sem isto dava para
-- cadastrar (product='core', plan_id='match:standard') e conceder um
-- entitlement de core apontando para um plano de match.
CREATE OR REPLACE FUNCTION shared.check_bundle_item_plan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_plan_product public.product_name;
BEGIN
  SELECT product INTO v_plan_product
    FROM shared.product_plans
   WHERE id = NEW.plan_id;

  IF v_plan_product IS DISTINCT FROM NEW.product THEN
    RAISE EXCEPTION 'plano % é do produto %, não de %',
      NEW.plan_id, COALESCE(v_plan_product::text, 'desconhecido'), NEW.product;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS product_bundle_items_check_plan ON shared.product_bundle_items;
CREATE TRIGGER product_bundle_items_check_plan
  BEFORE INSERT OR UPDATE ON shared.product_bundle_items
  FOR EACH ROW EXECUTE FUNCTION shared.check_bundle_item_plan();


-- 3. RLS e privilégios -------------------------------------------------------
-- Staff LÊ, não escreve. Mudar o que o IRON libera é mudar quem tem acesso a
-- quê, para todo mundo que comprar dali em diante — passa por migration, que
-- fica no histórico e no code review, e não por um select numa tela.

ALTER TABLE shared.product_bundles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared.product_bundle_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role manages product_bundles"
  ON shared.product_bundles FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE POLICY "service role manages product_bundle_items"
  ON shared.product_bundle_items FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE POLICY "product_bundles: staff read"
  ON shared.product_bundles FOR SELECT TO authenticated
  USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "product_bundle_items: staff read"
  ON shared.product_bundle_items FOR SELECT TO authenticated
  USING (public.is_internal_staff(auth.uid()));

REVOKE ALL ON shared.product_bundles      FROM anon, authenticated;
REVOKE ALL ON shared.product_bundle_items FROM anon, authenticated;

GRANT SELECT ON shared.product_bundles      TO authenticated;
GRANT SELECT ON shared.product_bundle_items TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON shared.product_bundles      TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON shared.product_bundle_items TO service_role;


-- 4. Seed: os dois programas -------------------------------------------------
-- Espelha PRODUCTS_BY_CONTRACT do onboarding-form-submit, que a partir desta
-- migration deixa de existir em código e passa a ser lido daqui.

-- Antes, os planos referenciados. `vanguard:standard`, `core:standard` e
-- `maestro:pro` EXISTEM em produção, mas nunca entraram numa migration — são
-- dados anteriores ao baseline. Consequência: num banco recriado do zero
-- (`npm run supabase:reset`, que é o teste de corretude das migrations) eles
-- não existem, e o INSERT dos itens abaixo morre na FK. Os valores são cópia
-- fiel do que está em produção, e o ON CONFLICT torna isto um no-op lá.
INSERT INTO shared.product_plans (id, product, name, tier, business_limit, allow_business_delete, is_active)
VALUES
  ('vanguard:standard', 'vanguard', 'Vanguard Standard', 'standard', NULL, true, true),
  ('core:standard',     'core',     'Core Standard',     'standard', NULL, true, true),
  ('maestro:pro',       'maestro',  'Maestro Pro',       'pro',      1,    true, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.product_bundles (id, name, description) VALUES
  ('vanguard', 'Vanguard',      'Libera o Vanguard e o Match.'),
  ('iron',     'IRON Business', 'Libera o Core, o Match e o Maestro IA (Pro).')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.product_bundle_items (bundle_id, product, plan_id, sort_order) VALUES
  ('vanguard', 'vanguard', 'vanguard:standard', 0),
  ('vanguard', 'match',    'match:standard',    1),
  ('iron',     'core',     'core:standard',     0),
  ('iron',     'match',    'match:standard',    1),
  ('iron',     'maestro',  'maestro:pro',       2)
ON CONFLICT (bundle_id, product) DO NOTHING;


-- 5. checkout_offers: produto único XOR programa -----------------------------

ALTER TABLE shared.checkout_offers
  ADD COLUMN IF NOT EXISTS bundle_id TEXT REFERENCES shared.product_bundles(id);

-- product/plan_id deixam de ser obrigatórios: numa oferta de programa quem
-- responde "o que isso libera" é o bundle. A CHECK abaixo é que garante que
-- sempre há exatamente uma resposta.
ALTER TABLE shared.checkout_offers
  ALTER COLUMN product DROP NOT NULL,
  ALTER COLUMN plan_id DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'checkout_offers_grant_target_check') THEN
    ALTER TABLE shared.checkout_offers ADD CONSTRAINT checkout_offers_grant_target_check
      CHECK (
        (bundle_id IS NOT NULL AND product IS NULL     AND plan_id IS NULL)
        OR
        (bundle_id IS NULL     AND product IS NOT NULL AND plan_id IS NOT NULL)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS checkout_offers_bundle_idx
  ON shared.checkout_offers (bundle_id)
  WHERE bundle_id IS NOT NULL;

COMMENT ON COLUMN shared.checkout_offers.bundle_id IS
  'Programa que a compra libera. XOR com product/plan_id: ou a oferta vende um produto único, ou vende um programa — nunca ambos, nunca nenhum.';

-- Staff edita o bundle da oferta pela aba Eventos (o GRANT de UPDATE na tabela
-- já é irrestrito por coluna; esta linha existe para o leitor não achar que
-- faltou algo).


-- 6. Seed: as duas ofertas de programa ---------------------------------------
-- Nascem INATIVAS e sem preço definitivo: preço e texto são conferidos na aba
-- Eventos antes de publicar. O que já está certo aqui é o que elas LIBERAM.
--
-- access_days fica NULL de propósito — acesso SEM PRAZO. Prazo de programa é
-- decisão comercial ainda em aberto, e um número chutado aqui viraria uma data
-- de expiração real na conta de quem comprar. A coluna já existe e funciona
-- (a oferta do Salus usa 180 dias); é só esta decisão que fica para depois.

INSERT INTO shared.checkout_offers (
  slug, name, description, headline, bundle_id, product, plan_id,
  amount_cents, access_days, is_active,
  cta_label, seller_name, support_email,
  payment_methods, max_installments, interest_free_installments, monthly_interest,
  max_quantity, quantity_label
)
VALUES
  (
    'vanguard', 'Vanguard',
    'Acesso ao Vanguard e ao Match.', 'Por apenas',
    'vanguard', NULL, NULL,
    100000,  -- R$ 1.000,00 — placeholder, ajuste antes de ativar
    NULL, false,
    'Pagar e Receber Agora', 'BRL Grupo', 'operacoes@brleducacao.com.br',
    ARRAY['credit_card', 'pix', 'boleto'], 12, 1, 0.0292,
    1, 'Quantidade'
  ),
  (
    'iron', 'IRON Business',
    'Acesso ao Core, ao Match e ao Maestro IA.', 'Por apenas',
    'iron', NULL, NULL,
    100000,  -- R$ 1.000,00 — placeholder, ajuste antes de ativar
    NULL, false,
    'Pagar e Receber Agora', 'BRL Grupo', 'operacoes@brleducacao.com.br',
    ARRAY['credit_card', 'pix', 'boleto'], 12, 1, 0.0292,
    1, 'Quantidade'
  )
ON CONFLICT (slug) DO NOTHING;
