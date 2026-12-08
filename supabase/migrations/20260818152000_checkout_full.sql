-- =========================================================================
-- Checkout completo: cartão + boleto, cupom, quantidade e página editável
--
-- Reproduz o que a página da Eduzz (chk.eduzz.com) entrega hoje para o
-- BRL Salus, para que a venda saia de lá e passe a rodar em casa:
--
--   apresentação  — banner, título, chamada, CTA, "Oferecido por"
--   evento        — início, término e local (blocos acima do formulário)
--   pagamento     — quais meios aparecem, em quantas parcelas, com que juros
--   cupom         — desconto validado no servidor
--   quantidade    — "Quantidade de ingressos"
--
-- REGRA QUE NÃO MUDA: o valor cobrado é calculado no servidor a partir destas
-- colunas. O navegador manda o que quer comprar (oferta, quantidade, cupom,
-- parcelas); quanto isso custa é decidido aqui.
-- =========================================================================


-- 1. checkout_offers — apresentação, evento e regras de pagamento ------------

ALTER TABLE shared.checkout_offers
  -- Apresentação
  ADD COLUMN IF NOT EXISTS banner_url      TEXT,
  ADD COLUMN IF NOT EXISTS headline        TEXT,
  ADD COLUMN IF NOT EXISTS cta_label       TEXT NOT NULL DEFAULT 'Pagar e Receber Agora',
  ADD COLUMN IF NOT EXISTS seller_name     TEXT,
  ADD COLUMN IF NOT EXISTS support_email   TEXT,

  -- Evento
  ADD COLUMN IF NOT EXISTS event_starts_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS event_ends_at   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS event_location  TEXT,

  -- Pagamento
  ADD COLUMN IF NOT EXISTS payment_methods TEXT[] NOT NULL DEFAULT ARRAY['pix'],
  ADD COLUMN IF NOT EXISTS max_installments           INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS interest_free_installments INTEGER NOT NULL DEFAULT 1,
  -- Juros ao mês do parcelamento. 0.0292 reproduz exatamente o "12x de R$ 39,69"
  -- sobre R$ 397,00 que a página da Eduzz anuncia (tabela Price).
  ADD COLUMN IF NOT EXISTS monthly_interest NUMERIC(6,4) NOT NULL DEFAULT 0.0292,

  -- Quantidade
  ADD COLUMN IF NOT EXISTS max_quantity  INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS quantity_label TEXT NOT NULL DEFAULT 'Quantidade';

DO $$
BEGIN
  -- Só meios que sabemos processar. Um valor solto aqui viraria um botão de
  -- pagamento que não paga.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'checkout_offers_payment_methods_check') THEN
    ALTER TABLE shared.checkout_offers ADD CONSTRAINT checkout_offers_payment_methods_check
      CHECK (
        array_length(payment_methods, 1) >= 1
        AND payment_methods <@ ARRAY['pix', 'credit_card', 'boleto']::TEXT[]
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'checkout_offers_installments_check') THEN
    ALTER TABLE shared.checkout_offers ADD CONSTRAINT checkout_offers_installments_check
      CHECK (
        max_installments BETWEEN 1 AND 12
        AND interest_free_installments BETWEEN 1 AND max_installments
        AND monthly_interest >= 0
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'checkout_offers_quantity_check') THEN
    ALTER TABLE shared.checkout_offers ADD CONSTRAINT checkout_offers_quantity_check
      CHECK (max_quantity BETWEEN 1 AND 50);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'checkout_offers_event_dates_check') THEN
    ALTER TABLE shared.checkout_offers ADD CONSTRAINT checkout_offers_event_dates_check
      CHECK (event_ends_at IS NULL OR event_starts_at IS NULL OR event_ends_at >= event_starts_at);
  END IF;
END $$;

COMMENT ON COLUMN shared.checkout_offers.monthly_interest IS
  'Juros ao mês do parcelamento (tabela Price). 0.0292 reproduz o "12x de R$ 39,69" sobre R$ 397,00 anunciado na Eduzz.';
COMMENT ON COLUMN shared.checkout_offers.interest_free_installments IS
  'Até quantas parcelas ficam sem juros. 1 = só o à vista não tem acréscimo.';
COMMENT ON COLUMN shared.checkout_offers.payment_methods IS
  'Meios exibidos no checkout. Restrito ao que sabemos processar de ponta a ponta.';


-- 2. checkout_coupons --------------------------------------------------------
-- Cupom pertence a um evento (offer_id NOT NULL): é assim que a tela edita
-- "cupons deste evento", e evita a armadilha de unicidade com offer_id nulo.

CREATE TABLE IF NOT EXISTS shared.checkout_coupons (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id       UUID NOT NULL REFERENCES shared.checkout_offers(id) ON DELETE CASCADE,

  -- Guardado em MAIÚSCULAS; a validação compara upper(input).
  code           TEXT NOT NULL,

  discount_type  TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  -- percent: 1..100. fixed: centavos.
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),

  max_uses       INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
  used_count     INTEGER NOT NULL DEFAULT 0,
  valid_until    TIMESTAMPTZ,
  is_active      BOOLEAN NOT NULL DEFAULT true,

  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT checkout_coupons_percent_range
    CHECK (discount_type <> 'percent' OR discount_value <= 100)
);

CREATE UNIQUE INDEX IF NOT EXISTS checkout_coupons_offer_code_idx
  ON shared.checkout_coupons (offer_id, upper(code));

CREATE INDEX IF NOT EXISTS checkout_coupons_offer_idx
  ON shared.checkout_coupons (offer_id);

COMMENT ON TABLE shared.checkout_coupons IS
  'Cupons por evento. O desconto é aplicado no servidor — o navegador manda só o código.';

ALTER TABLE shared.checkout_coupons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role manages checkout_coupons"
  ON shared.checkout_coupons FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- Staff administra os cupons pela aba Eventos.
CREATE POLICY "checkout_coupons: staff all"
  ON shared.checkout_coupons FOR ALL TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON shared.checkout_coupons TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON shared.checkout_coupons TO service_role;

DROP TRIGGER IF EXISTS checkout_coupons_set_updated_at ON shared.checkout_coupons;
CREATE TRIGGER checkout_coupons_set_updated_at
  BEFORE UPDATE ON shared.checkout_coupons
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- 3. payment_orders — o que foi comprado, e como ------------------------------

ALTER TABLE shared.payment_orders
  ADD COLUMN IF NOT EXISTS quantity          INTEGER NOT NULL DEFAULT 1,
  -- Preço unitário congelado na compra. amount_cents segue sendo o TOTAL cobrado.
  ADD COLUMN IF NOT EXISTS unit_amount_cents INTEGER,
  ADD COLUMN IF NOT EXISTS discount_cents    INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coupon_id         UUID REFERENCES shared.checkout_coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code       TEXT,
  ADD COLUMN IF NOT EXISTS payment_method    TEXT NOT NULL DEFAULT 'pix',
  ADD COLUMN IF NOT EXISTS installments      INTEGER NOT NULL DEFAULT 1,
  -- Boleto compensa em D+1/D+3; o comprador precisa do link e da linha digitável.
  ADD COLUMN IF NOT EXISTS boleto_url        TEXT,
  ADD COLUMN IF NOT EXISTS boleto_line       TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_orders_quantity_check') THEN
    ALTER TABLE shared.payment_orders ADD CONSTRAINT payment_orders_quantity_check
      CHECK (quantity > 0 AND installments >= 1 AND discount_cents >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_orders_method_check') THEN
    ALTER TABLE shared.payment_orders ADD CONSTRAINT payment_orders_method_check
      CHECK (payment_method IN ('pix', 'credit_card', 'boleto'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS payment_orders_coupon_idx
  ON shared.payment_orders (coupon_id) WHERE coupon_id IS NOT NULL;

-- O staff também lê as colunas novas (as de crédito seguem fora do GRANT).
GRANT SELECT (
  quantity, unit_amount_cents, discount_cents, coupon_code,
  payment_method, installments, boleto_url, boleto_line
) ON shared.payment_orders TO authenticated;


-- 4. Seed: o evento que hoje vive na Eduzz -----------------------------------
-- BRL Salus Agosto — 21 a 23/08/2026, SIG Brasília, R$ 397,00 em até 12x.
-- Os valores vêm da própria página de checkout da Eduzz.

INSERT INTO shared.product_plans (id, product, name, tier, business_limit, allow_business_delete, is_active)
VALUES ('salus:standard', 'salus', 'Salus Standard', 'standard', NULL, true, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shared.checkout_offers (
  slug, name, description, headline, product, plan_id, amount_cents, access_days, is_active,
  cta_label, seller_name, support_email,
  event_starts_at, event_ends_at, event_location,
  payment_methods, max_installments, interest_free_installments, monthly_interest,
  max_quantity, quantity_label
)
VALUES (
  'salus-agosto',
  'BRL Salus | Agosto',
  '3 dias para sair da operação, assumir o papel de empresário e preparar sua clínica para crescer com estratégia, lucro e autoridade em 2026.',
  'Por apenas',
  'salus',
  'salus:standard',
  39700,     -- R$ 397,00
  180,
  false,     -- nasce INATIVO: publique só depois de conferir o texto e o preço
  'Pagar e Receber Agora',
  'BRL Grupo',
  'operacoes@brleducacao.com.br',
  '2026-08-21 08:00:00-03',
  '2026-08-23 19:00:00-03',
  'Quadra SIG Quadra 2, n° 420/440 - SIG - Brasília, DF, 70610-420, Brasil',
  ARRAY['credit_card', 'pix', 'boleto'],
  12, 1, 0.0292,
  10, 'Quantidade de ingressos'
)
ON CONFLICT (slug) DO NOTHING;
