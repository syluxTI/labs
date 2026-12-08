-- =========================================================================
-- Checkout pagar.me — Pix, cobrança única, para LPs externas
--
-- Substitui o fluxo manual em que um admin clicava "Confirmar que o pagamento
-- foi recebido?" (AdminMatchMembers / AdminMatchDashboard) depois de alguém
-- avisar que o dinheiro caiu. Agora: LP externa → /checkout/<slug> → Pix →
-- webhook order.paid → conta criada + entitlement concedido, sem admin.
--
-- Três tabelas:
--   checkout_offers            — catálogo que as LPs linkam. É AQUI que preço
--                                passa a existir (product_plans não tem preço).
--   payment_orders             — um pedido por tentativa de compra.
--   pagarme_webhook_deliveries — dedup das entregas de webhook.
--
-- Todas ficam em `shared` (já exposto em config.toml) e são SERVICE-ROLE ONLY:
-- RLS ligada e nenhuma policy para anon/authenticated. O comprador não tem
-- sessão — a página pública fala com edge functions, nunca com o anon client.
-- Isso é deliberado: `payment_orders` guarda CPF, e-mail e telefone.
-- =========================================================================


-- 1. checkout_offers --------------------------------------------------------
-- Uma linha por oferta vendável. O slug é o que vai na URL que a LP externa
-- linka (/checkout/match-anual), e o amount_cents é a ÚNICA fonte de preço:
-- o valor jamais vem do corpo do request, senão o comprador se dá desconto.

CREATE TABLE IF NOT EXISTS shared.checkout_offers (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  description   TEXT,

  -- O que a compra libera.
  product       public.product_name NOT NULL,
  plan_id       TEXT NOT NULL REFERENCES shared.product_plans(id),

  amount_cents  INTEGER NOT NULL CHECK (amount_cents > 0),

  -- Prazo de acesso. NULL = acesso sem prazo (entitlement sem expires_at).
  access_days   INTEGER CHECK (access_days IS NULL OR access_days > 0),

  is_active     BOOLEAN NOT NULL DEFAULT true,

  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE shared.checkout_offers IS
  'Catálogo de ofertas do checkout público. Preço vive aqui porque shared.product_plans não tem coluna de preço. O slug é o que as LPs externas linkam.';

COMMENT ON COLUMN shared.checkout_offers.amount_cents IS
  'Valor em CENTAVOS. Fonte única do preço — o edge function lê daqui e nunca aceita valor vindo do cliente.';

COMMENT ON COLUMN shared.checkout_offers.access_days IS
  'Dias de acesso concedidos no pagamento. NULL = acesso sem prazo.';

-- FK sempre indexada (o JOIN com product_plans e o CASCADE dependem disso).
CREATE INDEX IF NOT EXISTS checkout_offers_plan_idx
  ON shared.checkout_offers (plan_id);

-- Lookup quente do checkout: resolver o slug de uma oferta ativa.
CREATE INDEX IF NOT EXISTS checkout_offers_active_slug_idx
  ON shared.checkout_offers (slug)
  WHERE is_active;

ALTER TABLE shared.checkout_offers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role manages checkout_offers"
  ON shared.checkout_offers
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP TRIGGER IF EXISTS checkout_offers_set_updated_at ON shared.checkout_offers;
CREATE TRIGGER checkout_offers_set_updated_at
  BEFORE UPDATE ON shared.checkout_offers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- 2. payment_orders ---------------------------------------------------------
-- Um pedido por tentativa de compra. Criado como 'pending' assim que o QR code
-- é gerado; vira 'paid' só quando o webhook RE-CONSULTOU o pedido na pagar.me
-- e confirmou. As colunas granted_* registram o que a liberação produziu, e são
-- o que torna a entrega auditável ("por que esse usuário tem acesso?").

CREATE TABLE IF NOT EXISTS shared.payment_orders (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id           UUID NOT NULL REFERENCES shared.checkout_offers(id),

  -- Identificadores do lado da pagar.me. NULL entre o INSERT e a resposta dela.
  pagarme_order_id   TEXT UNIQUE,
  pagarme_charge_id  TEXT,

  status             TEXT NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'paid', 'failed', 'canceled', 'expired')),

  -- Congelado no momento da compra: o preço da oferta pode mudar depois, e o
  -- que vale para conferência é o que foi cobrado.
  amount_cents       INTEGER NOT NULL CHECK (amount_cents > 0),

  buyer_name         TEXT NOT NULL,
  buyer_email        TEXT NOT NULL,
  buyer_document     TEXT,
  buyer_phone        TEXT,
  -- Só para o rate limit do endpoint público. Não é identidade de ninguém.
  buyer_ip           TEXT,

  -- Token opaco que a página de checkout usa pra consultar o próprio pedido sem
  -- sessão. Mesmo padrão do /core/book/:token. Não é adivinhável.
  status_token       TEXT NOT NULL UNIQUE,

  qr_code            TEXT,
  qr_code_url        TEXT,
  expires_at         TIMESTAMPTZ,
  paid_at            TIMESTAMPTZ,

  -- O que a liberação produziu.
  granted_user_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  granted_company_id UUID REFERENCES shared.companies(id) ON DELETE SET NULL,
  granted_at         TIMESTAMPTZ,

  -- Magic link gerado no fulfillment, para o comprador cair logado direto do
  -- checkout. É credencial de login em repouso, então: só é entregue a quem
  -- apresenta o status_token, é ZERADO na primeira entrega, e o comprador ainda
  -- recebe o e-mail de boas-vindas como caminho alternativo.
  magic_link_token   TEXT,
  magic_link_sent_at TIMESTAMPTZ,

  -- Último payload de webhook aplicado, pra depurar sem depender do dashboard.
  raw_webhook        JSONB,

  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE shared.payment_orders IS
  'Um pedido por tentativa de compra no checkout público. status só vira paid depois que o webhook re-consultou GET /orders/{id} na pagar.me — o corpo do webhook nunca é fonte da verdade.';

COMMENT ON COLUMN shared.payment_orders.status_token IS
  'Token opaco para a página pública consultar o pedido sem sessão. Nunca exposto em listagens.';

COMMENT ON COLUMN shared.payment_orders.amount_cents IS
  'Valor efetivamente cobrado, congelado na criação. A oferta pode mudar de preço depois.';

-- Lookup do webhook: chega o id da pagar.me e precisa achar o pedido.
CREATE INDEX IF NOT EXISTS payment_orders_pagarme_order_idx
  ON shared.payment_orders (pagarme_order_id)
  WHERE pagarme_order_id IS NOT NULL;

-- Lookup do polling da página.
CREATE INDEX IF NOT EXISTS payment_orders_status_token_idx
  ON shared.payment_orders (status_token);

-- FKs indexadas.
CREATE INDEX IF NOT EXISTS payment_orders_offer_idx
  ON shared.payment_orders (offer_id);
CREATE INDEX IF NOT EXISTS payment_orders_granted_user_idx
  ON shared.payment_orders (granted_user_id)
  WHERE granted_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_orders_granted_company_idx
  ON shared.payment_orders (granted_company_id)
  WHERE granted_company_id IS NOT NULL;

-- Sustentam o rate limit do endpoint público: quantos pedidos este e-mail / este
-- IP abriram nos últimos N minutos.
CREATE INDEX IF NOT EXISTS payment_orders_email_created_idx
  ON shared.payment_orders (buyer_email, created_at DESC);

CREATE INDEX IF NOT EXISTS payment_orders_ip_created_idx
  ON shared.payment_orders (buyer_ip, created_at DESC)
  WHERE buyer_ip IS NOT NULL;

ALTER TABLE shared.payment_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role manages payment_orders"
  ON shared.payment_orders
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP TRIGGER IF EXISTS payment_orders_set_updated_at ON shared.payment_orders;
CREATE TRIGGER payment_orders_set_updated_at
  BEFORE UPDATE ON shared.payment_orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- 3. pagarme_webhook_deliveries ---------------------------------------------
-- Dedup + auditoria das entregas. A PK É o dedup: a pagar.me reenvia webhooks,
-- e o INSERT que der conflito significa "já processei este". Espelha
-- public.gsengage_webhook_deliveries.

CREATE TABLE IF NOT EXISTS shared.pagarme_webhook_deliveries (
  id           TEXT PRIMARY KEY,          -- o `hook_...` da pagar.me
  type         TEXT,                      -- order.paid, charge.payment_failed, ...
  order_id     TEXT,                      -- or_... referenciado no payload
  applied      BOOLEAN NOT NULL DEFAULT false,
  note         TEXT,                      -- por que não aplicou, quando não aplicou
  payload      JSONB,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE shared.pagarme_webhook_deliveries IS
  'Dedup e auditoria das entregas de webhook da pagar.me. A PK (hook id) é o gate de idempotência: INSERT com conflito = entrega repetida.';

COMMENT ON COLUMN shared.pagarme_webhook_deliveries.applied IS
  'true quando a entrega efetivamente mudou estado (liberou acesso ou marcou falha). false + note quando foi ignorada.';

CREATE INDEX IF NOT EXISTS pagarme_webhook_deliveries_order_idx
  ON shared.pagarme_webhook_deliveries (order_id)
  WHERE order_id IS NOT NULL;

ALTER TABLE shared.pagarme_webhook_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role manages pagarme_webhook_deliveries"
  ON shared.pagarme_webhook_deliveries
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);


-- 4. Privilégios ------------------------------------------------------------
-- Least privilege: anon e authenticated não têm nada aqui. Todo acesso passa
-- pelas edge functions, que usam o service role.

REVOKE ALL ON shared.checkout_offers            FROM anon, authenticated;
REVOKE ALL ON shared.payment_orders             FROM anon, authenticated;
REVOKE ALL ON shared.pagarme_webhook_deliveries FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON shared.checkout_offers            TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON shared.payment_orders             TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON shared.pagarme_webhook_deliveries TO service_role;


-- 5. Seed -------------------------------------------------------------------
-- Plano exigido pela FK (mesmo padrão do salus:standard).
INSERT INTO shared.product_plans (id, product, name, tier, business_limit, allow_business_delete, is_active)
VALUES ('match:standard', 'match', 'Match Standard', 'standard', NULL, true, true)
ON CONFLICT (id) DO NOTHING;

-- Oferta de teste: Match é exatamente onde vive o botão manual que este
-- checkout substitui. Nasce INATIVA — em produção ninguém deve conseguir
-- abrir um checkout de R$ 1,00 por acidente; ative pela aba Eventos quando
-- for testar de verdade.
INSERT INTO shared.checkout_offers (slug, name, description, product, plan_id, amount_cents, access_days, is_active)
VALUES (
  'match-teste',
  'BRL Match — oferta de teste',
  'Oferta usada para validar o checkout ponta a ponta. Não divulgue este link.',
  'match',
  'match:standard',
  100,      -- R$ 1,00
  365,
  false
)
ON CONFLICT (slug) DO NOTHING;
