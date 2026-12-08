-- =========================================================================
-- O e-mail de acesso falhou? Alguém precisa ficar sabendo.
--
-- Hoje o resultado do envio morre numa linha de log. A aba Clientes mostra
-- "acesso liberado" em verde e pronto — mesmo quando o e-mail não saiu.
--
-- Para quem JÁ é cliente isso é irrelevante: ele tem senha e entra pelo login.
-- Para quem acabou de comprar, não: `bootstrapAccount` cria a conta com uma
-- senha aleatória que ninguém conhece (crypto.randomUUID duas vezes, gerada em
-- memória e descartada). As duas portas do comprador novo são o magic link
-- deste e-mail e o "Esqueci minha senha" — e as duas saem pela Resend. E-mail
-- que não sai é cliente pagante trancado do lado de fora, com o acesso já
-- concedido no banco e nenhum jeito de chegar nele.
--
-- Então o desfecho do envio passa a viver no pedido, e a tela mostra.
-- =========================================================================

ALTER TABLE shared.payment_orders
  ADD COLUMN IF NOT EXISTS email_status  TEXT,
  ADD COLUMN IF NOT EXISTS email_error   TEXT,
  ADD COLUMN IF NOT EXISTS email_sent_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_orders_email_status_check') THEN
    ALTER TABLE shared.payment_orders ADD CONSTRAINT payment_orders_email_status_check
      CHECK (email_status IS NULL OR email_status IN ('sent', 'failed', 'skipped'));
  END IF;
END $$;

COMMENT ON COLUMN shared.payment_orders.email_status IS
  'Desfecho do e-mail de acesso: sent | failed | skipped (sem chave da Resend). NULL = pedido anterior a esta coluna, ou ainda não liberado — NULL não é falha, e a tela não deve tratá-lo como tal.';

COMMENT ON COLUMN shared.payment_orders.email_error IS
  'Motivo da falha, truncado. Só para diagnóstico do time — nunca vai para o comprador.';

-- Sustenta a pergunta que a aba Clientes faz: quais compras liberadas não
-- tiveram o e-mail entregue? Parcial porque só o desvio interessa.
CREATE INDEX IF NOT EXISTS payment_orders_email_problema_idx
  ON shared.payment_orders (granted_at DESC)
  WHERE email_status IN ('failed', 'skipped');

-- Staff lê junto do resto do pedido. Segue de fora do GRANT tudo que é
-- credencial (status_token) — isto é diagnóstico de entrega, não acesso.
GRANT SELECT (email_status, email_error, email_sent_at)
  ON shared.payment_orders TO authenticated;
