-- =========================================================================
-- Segurança: remove o armazenamento do magic link no pedido
--
-- As colunas magic_link_token / magic_link_sent_at guardavam uma CREDENCIAL DE
-- LOGIN no pedido, entregue depois pela tela de status (pagarme-order-status).
-- Como quem paga não prova ser dono do e-mail comprado, isso permitia takeover
-- de conta: pagar a oferta mais barata em nome de outro e cair logado como ele.
--
-- O acesso agora viaja SÓ por e-mail (magic link enviado a buyer_email pelo
-- pagarme-webhook), então o pedido não precisa — nem deve — guardar a
-- credencial. Guardar credencial de login em repouso, numa tabela consultável
-- por qualquer service-role, é risco à toa.
--
-- Estas migrations do checkout ainda não estão em produção; a coluna nasce e
-- morre no mesmo conjunto não publicado. IF EXISTS mantém o replay idempotente.
-- =========================================================================

ALTER TABLE shared.payment_orders
  DROP COLUMN IF EXISTS magic_link_token,
  DROP COLUMN IF EXISTS magic_link_sent_at;
