// A decisão de liberar (ou não) o acesso depois de um webhook de pagamento.
//
// Está separada do handler HTTP de propósito: esta é a regra mais importante do
// sistema — é ela que decide quem ganha acesso pago — e regra importante presa
// dentro de um `Deno.serve` não é testável. Aqui é função pura, testada em
// vitest, e o `pagarme-webhook` só executa o que ela decidir.
//
// A regra central: quem autoriza a liberação é o status RE-CONSULTADO em
// GET /orders/{id}, nunca o corpo do webhook. Um webhook forjado chega aqui
// como `remoteStatus` diferente de "paid" (porque a re-consulta é que preenche
// esse campo) e não libera nada.

import type { ProductGrant } from "./product-grants.ts";

export interface FulfillmentOffer {
  /**
   * O que a oferta libera. Lista, e não um par solto, porque a BRL vende
   * PROGRAMA: Vanguard libera vanguard+match, IRON libera core+match+maestro.
   * Oferta de produto único é o caso de um item só — resolvido em
   * `loadOfferGrants`, para que esta regra não precise saber a diferença.
   */
  grants: ProductGrant[];
  /** Dias de acesso; null = sem prazo. Vale para o programa inteiro. */
  accessDays: number | null;
}

export interface FulfillmentOrderState {
  /**
   * Status do pedido segundo a RE-CONSULTA na pagar.me (GET /orders/{id}).
   * `null` quando a re-consulta falhou — e falha nunca libera.
   */
  remoteStatus: string | null | undefined;
  /** Status da nossa linha em shared.payment_orders, antes desta entrega. */
  localStatus: string;
}

export type FulfillmentDecision =
  | { grant: false; reason: string; markFailed: boolean }
  | { grant: true; grants: ProductGrant[]; expiresAt: string | null };

/** Status da pagar.me que significam "não vai entrar dinheiro". */
const TERMINAL_FAILURES = ["failed", "canceled", "payment_failed"];

/**
 * Decide o que fazer com uma entrega de webhook já verificada.
 *
 * @param state  status remoto (re-consultado) + status local atual
 * @param offer  a oferta comprada
 * @param nowIso instante de referência, injetado pra decisão ser determinística
 */
export function decideFulfillment(
  state: FulfillmentOrderState,
  offer: FulfillmentOffer,
  nowIso: string,
): FulfillmentDecision {
  const remote = (state.remoteStatus ?? "").toLowerCase();

  // Idempotência: a pagar.me reenvia webhooks. Já liberado, não libera de novo.
  // Esta checagem vem ANTES da de status para que uma reentrega tardia de um
  // pedido já pago não seja confundida com falha.
  if (state.localStatus === "paid") {
    return { grant: false, reason: "pedido já liberado anteriormente", markFailed: false };
  }

  if (remote === "paid") {
    // Pago, mas a oferta não diz o que entregar. Acontece se um programa ficar
    // sem itens, ou se a oferta perder o produto. NÃO marca como falha: o
    // dinheiro entrou de verdade, o defeito é de catálogo, e marcar failed
    // esconderia uma compra legítima que precisa ser resolvida na mão.
    if (offer.grants.length === 0) {
      return {
        grant: false,
        reason: "oferta paga não define nenhum produto a liberar",
        markFailed: false,
      };
    }

    return {
      grant: true,
      grants: offer.grants,
      expiresAt: computeExpiresAt(offer.accessDays, nowIso),
    };
  }

  if (TERMINAL_FAILURES.includes(remote)) {
    return { grant: false, reason: `pagamento não concluído (${remote})`, markFailed: true };
  }

  if (!remote) {
    // Re-consulta falhou. Não liberar e NÃO marcar como falha: o pedido pode
    // muito bem estar pago — só não conseguimos confirmar agora. Marcar failed
    // aqui apagaria uma compra legítima por causa de uma indisponibilidade.
    return {
      grant: false,
      reason: "não foi possível confirmar o pedido na pagar.me",
      markFailed: false,
    };
  }

  return { grant: false, reason: `pedido ainda não pago (${remote})`, markFailed: false };
}

/** `accessDays` vira um instante de expiração; null = acesso sem prazo. */
export function computeExpiresAt(accessDays: number | null, nowIso: string): string | null {
  if (accessDays === null || accessDays === undefined) return null;
  if (!Number.isFinite(accessDays) || accessDays <= 0) return null;
  const base = new Date(nowIso).getTime();
  if (Number.isNaN(base)) return null;
  return new Date(base + accessDays * 24 * 60 * 60 * 1000).toISOString();
}
