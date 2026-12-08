-- =========================================================================
-- Aba "Eventos": acesso da equipe interna ao catálogo de checkout
--
-- A migration do checkout (20260811120000) deixou tudo service-role only,
-- porque o comprador é anônimo e as edge functions eram os únicos clientes.
-- Agora a equipe interna precisa CRIAR as ofertas pela interface, então o
-- staff ganha acesso — e só o staff.
--
-- Duas superfícies, com privilégios bem diferentes:
--
--   checkout_offers  — CRUD completo pro staff. É o catálogo de vendas.
--   payment_orders   — SELECT, e AINDA ASSIM só de algumas colunas.
--
-- O recorte de colunas em payment_orders é o ponto importante: a tabela guarda
-- `magic_link_token` (uma credencial de login válida do comprador) e
-- `status_token` (que dá acesso ao pedido sem sessão). Um SELECT * daria a
-- qualquer consultor a capacidade de entrar na conta de um cliente pagante.
-- GRANT por coluna é o que impede isso no banco, não na aplicação.
-- =========================================================================


-- 1. checkout_offers — CRUD do staff -----------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON shared.checkout_offers TO authenticated;

CREATE POLICY "checkout_offers: staff read"
  ON shared.checkout_offers FOR SELECT TO authenticated
  USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "checkout_offers: staff insert"
  ON shared.checkout_offers FOR INSERT TO authenticated
  WITH CHECK (public.is_internal_staff(auth.uid()));

CREATE POLICY "checkout_offers: staff update"
  ON shared.checkout_offers FOR UPDATE TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

CREATE POLICY "checkout_offers: staff delete"
  ON shared.checkout_offers FOR DELETE TO authenticated
  USING (public.is_internal_staff(auth.uid()));


-- 2. payment_orders — leitura restrita ---------------------------------------
-- Sem UPDATE/INSERT/DELETE: o estado de um pedido é escrito pelo webhook, a
-- partir da re-consulta na pagar.me. Ninguém marca um pedido como pago na mão —
-- era exatamente isso que o botão manual fazia, e é o que estamos eliminando.
--
-- Colunas deliberadamente FORA da lista: magic_link_token, status_token,
-- raw_webhook, buyer_ip.

GRANT SELECT (
  id,
  offer_id,
  pagarme_order_id,
  pagarme_charge_id,
  status,
  amount_cents,
  buyer_name,
  buyer_email,
  buyer_document,
  buyer_phone,
  expires_at,
  paid_at,
  granted_user_id,
  granted_company_id,
  granted_at,
  created_at,
  updated_at
) ON shared.payment_orders TO authenticated;

CREATE POLICY "payment_orders: staff read"
  ON shared.payment_orders FOR SELECT TO authenticated
  USING (public.is_internal_staff(auth.uid()));


-- 3. Sanidade ----------------------------------------------------------------
-- pagarme_webhook_deliveries segue service-role only: é log de integração, não
-- tem por que aparecer numa tela.

COMMENT ON POLICY "payment_orders: staff read" ON shared.payment_orders IS
  'Staff lê pedidos para conferência. O GRANT por coluna exclui magic_link_token e status_token — ler qualquer um dos dois permitiria entrar na conta do comprador.';
