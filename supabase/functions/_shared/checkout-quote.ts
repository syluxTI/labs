// Carrega a oferta + o cupom e calcula o preço. É a ÚNICA porta por onde um
// valor de cobrança nasce.
//
// Existe para que `checkout-quote` (o que a tela mostra) e `pagarme-create-order`
// (o que a pagar.me cobra) não possam divergir: as duas chamam esta função com
// os mesmos parâmetros e recebem o mesmo número. Se cada uma tivesse a sua
// cópia, bastaria uma mudar para a página anunciar um preço e a fatura chegar
// com outro — e o cliente descobriria isso depois de pagar.
//
// O navegador manda O QUE quer comprar. Quanto custa sai daqui.

import {
  computePricing,
  type PricingBreakdown,
  type PricingCoupon,
} from "./checkout-pricing.ts";

export interface LoadedOffer {
  id: string;
  slug: string;
  name: string;
  // Nullable desde os programas (bundles): oferta de programa não tem produto
  // avulso. Nada aqui usa os dois — quem resolve o que a compra libera é o
  // webhook, via loadOfferGrants.
  product: string | null;
  plan_id: string | null;
  amount_cents: number;
  access_days: number | null;
  max_quantity: number;
  payment_methods: string[];
  max_installments: number;
  interest_free_installments: number;
  monthly_interest: number | string;
  cta_label: string | null;
  seller_name: string | null;
  support_email: string | null;
}

export interface LoadedCoupon {
  id: string;
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  max_uses: number | null;
  used_count: number;
  valid_until: string | null;
  is_active: boolean;
}

export interface QuoteParams {
  slug: string;
  quantity: number;
  paymentMethod: string;
  installments: number;
  couponCode?: string | null;
}

export type QuoteOutcome =
  | { ok: false; status: number; error: string }
  | { ok: true; offer: LoadedOffer; coupon: LoadedCoupon | null; breakdown: PricingBreakdown };

const OFFER_COLUMNS = `
  id, slug, name, product, plan_id, amount_cents, access_days,
  max_quantity, payment_methods, max_installments, interest_free_installments,
  monthly_interest, cta_label, seller_name, support_email
`;

export async function quoteCheckout(
  // Client do Supabase sem tipos: as tabelas de `shared` não estão nos tipos
  // gerados. Mesmo contorno usado nas demais functions.
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  params: QuoteParams,
  nowIso: string,
): Promise<QuoteOutcome> {
  const slug = (params.slug ?? "").trim();
  if (!slug) return { ok: false, status: 400, error: "Oferta não informada." };

  const { data: offer, error } = await admin
    .schema("shared")
    .from("checkout_offers")
    .select(OFFER_COLUMNS)
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (error) return { ok: false, status: 500, error: "Serviço indisponível." };
  if (!offer) return { ok: false, status: 404, error: "Oferta não encontrada." };

  // ── Cupom ───────────────────────────────────────────────────────────────
  let coupon: LoadedCoupon | null = null;
  const code = (params.couponCode ?? "").trim();
  if (code) {
    const { data: found, error: couponErr } = await admin
      .schema("shared")
      .from("checkout_coupons")
      .select("id, code, discount_type, discount_value, max_uses, used_count, valid_until, is_active")
      .eq("offer_id", offer.id)
      // Guardamos em maiúsculas; comparar assim evita "BLACK" vs "black".
      .eq("code", code.toUpperCase())
      .maybeSingle();

    if (couponErr) return { ok: false, status: 500, error: "Serviço indisponível." };
    // Código inexistente é recusado aqui — computePricing só julga cupom que existe.
    if (!found) return { ok: false, status: 400, error: "Cupom inválido." };
    coupon = found as LoadedCoupon;
  }

  const pricingCoupon: PricingCoupon | null = coupon
    ? {
        discountType: coupon.discount_type,
        discountValue: coupon.discount_value,
        maxUses: coupon.max_uses,
        usedCount: coupon.used_count,
        validUntil: coupon.valid_until,
        isActive: coupon.is_active,
      }
    : null;

  const pricing = computePricing(
    {
      amountCents: offer.amount_cents,
      maxQuantity: offer.max_quantity,
      paymentMethods: offer.payment_methods,
      maxInstallments: offer.max_installments,
      interestFreeInstallments: offer.interest_free_installments,
      monthlyInterest: Number(offer.monthly_interest),
    },
    {
      quantity: params.quantity,
      paymentMethod: params.paymentMethod,
      installments: params.installments,
      coupon: pricingCoupon,
    },
    nowIso,
  );

  if (!pricing.ok) return { ok: false, status: 400, error: pricing.error };

  return { ok: true, offer: offer as LoadedOffer, coupon, breakdown: pricing.breakdown };
}
