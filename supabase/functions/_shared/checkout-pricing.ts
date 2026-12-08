// Cálculo do preço do checkout. Puro, sem rede, sem banco.
//
// É a regra mais sensível do sistema depois da liberação de acesso: define
// quanto o comprador paga. Por isso mora aqui, isolada e testada, e NUNCA no
// navegador. O front manda o que quer comprar (oferta, quantidade, cupom,
// parcelas); quanto isso custa é decidido no servidor, com estes valores.
//
// PARCELAMENTO: tabela Price (o padrão do mercado brasileiro).
//     PMT = PV × i / (1 − (1+i)^−n)
// Com PV = R$ 397,00, i = 2,92% a.m. e n = 12, dá R$ 39,69 — exatamente o
// "12x de R$ 39,69" que a página da Eduzz anuncia hoje para o BRL Salus. Esse
// número está travado em teste: se alguém mexer na fórmula, o teste cai.

export type PaymentMethod = "pix" | "credit_card" | "boleto";

export interface PricingOffer {
  /** Preço unitário em centavos. */
  amountCents: number;
  maxQuantity: number;
  paymentMethods: string[];
  maxInstallments: number;
  /** Até quantas parcelas ficam sem acréscimo. */
  interestFreeInstallments: number;
  /** Juros ao mês, decimal (0.0292 = 2,92%). */
  monthlyInterest: number;
}

export interface PricingCoupon {
  discountType: "percent" | "fixed";
  /** percent: 1..100. fixed: centavos. */
  discountValue: number;
  maxUses: number | null;
  usedCount: number;
  validUntil: string | null;
  isActive: boolean;
}

export interface PricingRequest {
  quantity: number;
  paymentMethod: string;
  installments: number;
  coupon?: PricingCoupon | null;
}

export interface PricingBreakdown {
  unitAmountCents: number;
  quantity: number;
  subtotalCents: number;
  discountCents: number;
  /** Base após o desconto, antes de juros. */
  netCents: number;
  installments: number;
  installmentCents: number;
  /** Acréscimo do parcelamento. Zero quando sem juros. */
  interestCents: number;
  /** O que a pagar.me vai cobrar de fato. */
  totalCents: number;
  /** false quando o valor da parcela é arredondado só para exibição. */
  installmentExact: boolean;
}

export type PricingResult =
  | { ok: false; error: string }
  | { ok: true; breakdown: PricingBreakdown };

/** Motivo pelo qual um cupom não vale — null quando vale. */
export function couponRejection(
  coupon: PricingCoupon,
  nowIso: string,
): string | null {
  if (!coupon.isActive) return "Cupom inválido.";
  if (coupon.validUntil) {
    const until = new Date(coupon.validUntil).getTime();
    const now = new Date(nowIso).getTime();
    if (!Number.isNaN(until) && !Number.isNaN(now) && now > until) {
      return "Cupom expirado.";
    }
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return "Cupom esgotado.";
  }
  return null;
}

/** Desconto em centavos, limitado ao subtotal (cupom não gera troco). */
export function discountFor(coupon: PricingCoupon, subtotalCents: number): number {
  const raw =
    coupon.discountType === "percent"
      ? Math.round((subtotalCents * coupon.discountValue) / 100)
      : coupon.discountValue;
  return Math.max(0, Math.min(raw, subtotalCents));
}

/**
 * Valor da parcela pela tabela Price, em centavos.
 * Exportado porque é o número que aparece na vitrine ("12x de R$ 39,69").
 */
export function installmentAmount(
  principalCents: number,
  monthlyInterest: number,
  installments: number,
): number {
  if (installments <= 1 || monthlyInterest <= 0) {
    return Math.round(principalCents / Math.max(1, installments));
  }
  const i = monthlyInterest;
  const n = installments;
  const factor = i / (1 - Math.pow(1 + i, -n));
  return Math.round(principalCents * factor);
}

/**
 * Calcula o preço final. Devolve erro em vez de lançar — quem chama é um
 * handler HTTP que precisa transformar isso em mensagem para o comprador.
 */
export function computePricing(
  offer: PricingOffer,
  req: PricingRequest,
  nowIso: string,
): PricingResult {
  // ── Quantidade ────────────────────────────────────────────────────────
  const quantity = Math.trunc(req.quantity);
  if (!Number.isFinite(quantity) || quantity < 1) {
    return { ok: false, error: "Quantidade inválida." };
  }
  if (quantity > offer.maxQuantity) {
    return { ok: false, error: `Máximo de ${offer.maxQuantity} por compra.` };
  }

  // ── Meio de pagamento ─────────────────────────────────────────────────
  if (!offer.paymentMethods.includes(req.paymentMethod)) {
    return { ok: false, error: "Forma de pagamento indisponível." };
  }

  // ── Parcelas ──────────────────────────────────────────────────────────
  // Só cartão parcela. Pix e boleto são sempre à vista, independente do que
  // o cliente mandar — aceitar `installments: 12` num Pix cobraria a mais.
  let installments = 1;
  if (req.paymentMethod === "credit_card") {
    installments = Math.trunc(req.installments);
    if (!Number.isFinite(installments) || installments < 1) {
      return { ok: false, error: "Parcelamento inválido." };
    }
    if (installments > offer.maxInstallments) {
      return { ok: false, error: `Máximo de ${offer.maxInstallments}x.` };
    }
  }

  // ── Subtotal e desconto ───────────────────────────────────────────────
  const unitAmountCents = offer.amountCents;
  const subtotalCents = unitAmountCents * quantity;

  let discountCents = 0;
  if (req.coupon) {
    const rejection = couponRejection(req.coupon, nowIso);
    if (rejection) return { ok: false, error: rejection };
    discountCents = discountFor(req.coupon, subtotalCents);
  }

  const netCents = subtotalCents - discountCents;
  if (netCents <= 0) {
    return { ok: false, error: "Valor final precisa ser maior que zero." };
  }

  // ── Juros ─────────────────────────────────────────────────────────────
  const semJuros = installments <= offer.interestFreeInstallments;

  if (semJuros) {
    return {
      ok: true,
      breakdown: {
        unitAmountCents,
        quantity,
        subtotalCents,
        discountCents,
        netCents,
        installments,
        // Sem juros o total é fechado: a parcela exibida é só a divisão, e a
        // pagar.me distribui os centavos que sobram.
        installmentCents: Math.round(netCents / installments),
        interestCents: 0,
        totalCents: netCents,
        installmentExact: installments === 1,
      },
    };
  }

  const installmentCents = installmentAmount(netCents, offer.monthlyInterest, installments);
  const totalCents = installmentCents * installments;

  return {
    ok: true,
    breakdown: {
      unitAmountCents,
      quantity,
      subtotalCents,
      discountCents,
      netCents,
      installments,
      installmentCents,
      interestCents: totalCents - netCents,
      totalCents,
      installmentExact: true,
    },
  };
}

export interface InstallmentOption {
  installments: number;
  installmentCents: number;
  totalCents: number;
  hasInterest: boolean;
}

/** Opções do seletor de parcelas, já com o desconto aplicado na base. */
export function buildInstallmentOptions(
  offer: PricingOffer,
  netCents: number,
): InstallmentOption[] {
  const out: InstallmentOption[] = [];
  for (let n = 1; n <= offer.maxInstallments; n++) {
    const semJuros = n <= offer.interestFreeInstallments;
    if (semJuros) {
      out.push({
        installments: n,
        installmentCents: Math.round(netCents / n),
        totalCents: netCents,
        hasInterest: false,
      });
    } else {
      const cents = installmentAmount(netCents, offer.monthlyInterest, n);
      out.push({
        installments: n,
        installmentCents: cents,
        totalCents: cents * n,
        hasInterest: true,
      });
    }
  }
  return out;
}
