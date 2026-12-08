-- Consumo de cupom, atômico.
--
-- O webhook precisa somar 1 em used_count quando um pedido com cupom é pago.
-- Fazer isso como leitura + escrita pelo PostgREST abriria corrida: duas
-- compras simultâneas leriam used_count = 9, ambas gravariam 10, e um cupom de
-- max_uses = 10 seria usado 11 vezes. O UPDATE aqui resolve no banco.
--
-- Retorna o novo total (ou NULL se o cupom sumiu) para o log do webhook.

CREATE OR REPLACE FUNCTION shared.consume_checkout_coupon(p_coupon_id UUID)
RETURNS INTEGER
LANGUAGE sql
SECURITY DEFINER
SET search_path = shared, public
AS $$
  UPDATE shared.checkout_coupons
     SET used_count = used_count + 1
   WHERE id = p_coupon_id
  RETURNING used_count;
$$;

COMMENT ON FUNCTION shared.consume_checkout_coupon(UUID) IS
  'Incrementa used_count de forma atômica quando um pedido com cupom é pago. Evita a corrida do read-modify-write que permitiria estourar max_uses.';

-- Só o service role (o webhook) consome cupom. Nem anon nem authenticated.
REVOKE ALL ON FUNCTION shared.consume_checkout_coupon(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION shared.consume_checkout_coupon(UUID) TO service_role;
