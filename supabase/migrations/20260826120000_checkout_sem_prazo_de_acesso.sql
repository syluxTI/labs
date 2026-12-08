-- =========================================================================
-- Acesso comprado não expira (por enquanto)
--
-- Expiração de acesso é decisão comercial que ainda não foi tomada, e a
-- funcionalidade não está implementada. Enquanto isso, o que o checkout vende
-- é acesso SEM PRAZO — e a única forma de garantir isso é não haver prazo
-- nenhum em lugar nenhum.
--
-- O estado até aqui era meio-termo, que é pior que qualquer um dos dois: as
-- ofertas de programa (iron, vanguard) nasceram sem prazo, mas as duas ofertas
-- anteriores seguiam com access_days — salus-agosto com 180 e match-teste com
-- 365. A primeira compra real (R$ 1,00 em match-teste) provou o efeito: o
-- comprador recebeu um entitlement de Match expirando em 2027, sem que
-- ninguém tivesse decidido isso.
--
-- Esta migration zera os dois lados: o catálogo, para nada novo nascer com
-- prazo, e o que já foi concedido POR COMPRA, para ninguém ficar com uma data
-- de expiração que não foi decidida.
--
-- A coluna `access_days` e o `computeExpiresAt` do fulfillment CONTINUAM
-- existindo. Não são lixo — são a base de quando a expiração for implementada
-- de fato. O que sai agora é o campo na tela, para que não haja como cadastrar
-- um prazo por acidente enquanto a regra não existe.
-- =========================================================================


-- 1. Catálogo -----------------------------------------------------------------

UPDATE shared.checkout_offers
   SET access_days = NULL
 WHERE access_days IS NOT NULL;

COMMENT ON COLUMN shared.checkout_offers.access_days IS
  'Dias de acesso concedidos no pagamento. NULL = acesso sem prazo. HOJE É SEMPRE NULL: a expiração ainda não foi implementada e o campo saiu da tela de edição (migration 20260826120000). A coluna permanece para quando a regra existir.';


-- 2. O que já foi concedido por compra ----------------------------------------
-- Recorte estreito de propósito: só entitlements de empresas que receberam
-- acesso por um pedido PAGO do checkout, e só nos produtos que aquela compra
-- libera. Entitlement com prazo vindo de outro caminho (concessão manual,
-- evento, cortesia) não é assunto desta migration e fica intocado.

WITH comprados AS (
  SELECT DISTINCT
         o.granted_company_id AS company_id,
         COALESCE(i.product, of.product) AS product
    FROM shared.payment_orders o
    JOIN shared.checkout_offers of ON of.id = o.offer_id
    LEFT JOIN shared.product_bundle_items i ON i.bundle_id = of.bundle_id
   WHERE o.status = 'paid'
     AND o.granted_company_id IS NOT NULL
)
UPDATE shared.company_entitlements e
   SET expires_at = NULL,
       updated_at = now()
  FROM comprados c
 WHERE e.company_id = c.company_id
   AND e.product = c.product
   AND e.expires_at IS NOT NULL;
