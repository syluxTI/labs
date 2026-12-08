import { describe, expect, it } from "vitest";
import {
  buildInstallmentOptions,
  computePricing,
  couponRejection,
  discountFor,
  installmentAmount,
  type PricingCoupon,
  type PricingOffer,
  type PricingResult,
} from "../../supabase/functions/_shared/checkout-pricing.ts";

const NOW = "2026-08-12T12:00:00.000Z";

/** A oferta real do BRL Salus Agosto, como está anunciada na Eduzz. */
const SALUS: PricingOffer = {
  amountCents: 39700, // R$ 397,00
  maxQuantity: 10,
  paymentMethods: ["credit_card", "pix", "boleto"],
  maxInstallments: 12,
  interestFreeInstallments: 1,
  monthlyInterest: 0.0292,
};

const cupom = (over: Partial<PricingCoupon> = {}): PricingCoupon => ({
  discountType: "percent",
  discountValue: 10,
  maxUses: null,
  usedCount: 0,
  validUntil: null,
  isActive: true,
  ...over,
});

function ok(r: PricingResult) {
  if (!r.ok) throw new Error("esperava sucesso, veio erro");
  return (r as Extract<PricingResult, { ok: true }>).breakdown;
}

// strictNullChecks off ⇒ o TS não estreita a união sozinho; a asserção em
// runtime garante o ramo e o cast dá o tipo pro resto do teste.
function erro(r: PricingResult): Extract<PricingResult, { ok: false }> {
  if (r.ok) throw new Error("esperava erro, veio sucesso");
  return r as Extract<PricingResult, { ok: false }>;
}

describe("installmentAmount — tabela Price", () => {
  it("reproduz o 12x de R$ 39,69 anunciado para o Salus (R$ 397 a 2,92% a.m.)", () => {
    // Este número é a âncora da fórmula inteira: veio da página da Eduzz.
    expect(installmentAmount(39700, 0.0292, 12)).toBe(3969);
  });

  it("à vista não tem acréscimo", () => {
    expect(installmentAmount(39700, 0.0292, 1)).toBe(39700);
  });

  it("juros zero é divisão simples", () => {
    expect(installmentAmount(120000, 0, 12)).toBe(10000);
  });

  it("mais parcelas encarecem a parcela em relação à divisão simples", () => {
    const simples = Math.round(39700 / 6);
    expect(installmentAmount(39700, 0.0292, 6)).toBeGreaterThan(simples);
  });
});

describe("computePricing — cartão parcelado", () => {
  it("12x devolve parcela de R$ 39,69 e total de R$ 476,28", () => {
    const b = ok(
      computePricing(SALUS, { quantity: 1, paymentMethod: "credit_card", installments: 12 }, NOW),
    );

    expect(b.installmentCents).toBe(3969);
    expect(b.totalCents).toBe(47628);
    expect(b.interestCents).toBe(47628 - 39700);
    expect(b.installmentExact).toBe(true);
  });

  it("total é sempre parcela × número de parcelas — sem sobra de centavo", () => {
    for (let n = 2; n <= 12; n++) {
      const b = ok(
        computePricing(SALUS, { quantity: 1, paymentMethod: "credit_card", installments: n }, NOW),
      );
      expect(b.totalCents).toBe(b.installmentCents * n);
    }
  });

  it("à vista no cartão cobra o valor cheio, sem juros", () => {
    const b = ok(
      computePricing(SALUS, { quantity: 1, paymentMethod: "credit_card", installments: 1 }, NOW),
    );

    expect(b.totalCents).toBe(39700);
    expect(b.interestCents).toBe(0);
  });

  it("recusa parcelamento acima do máximo da oferta", () => {
    const r = erro(
      computePricing(SALUS, { quantity: 1, paymentMethod: "credit_card", installments: 13 }, NOW),
    );
    expect(r.error).toContain("12x");
  });

  it("respeita as parcelas sem juros configuradas", () => {
    const semJurosAte3: PricingOffer = { ...SALUS, interestFreeInstallments: 3 };
    const b = ok(
      computePricing(semJurosAte3, { quantity: 1, paymentMethod: "credit_card", installments: 3 }, NOW),
    );

    expect(b.totalCents).toBe(39700);
    expect(b.interestCents).toBe(0);
  });
});

describe("computePricing — Pix e boleto", () => {
  it.each(["pix", "boleto"])("%s ignora parcelamento pedido pelo cliente", (method) => {
    // Aceitar installments num Pix cobraria juros de um parcelamento que não existe.
    const b = ok(computePricing(SALUS, { quantity: 1, paymentMethod: method, installments: 12 }, NOW));

    expect(b.installments).toBe(1);
    expect(b.totalCents).toBe(39700);
    expect(b.interestCents).toBe(0);
  });

  it("recusa meio de pagamento que a oferta não habilitou", () => {
    const soPix: PricingOffer = { ...SALUS, paymentMethods: ["pix"] };
    const r = erro(
      computePricing(soPix, { quantity: 1, paymentMethod: "credit_card", installments: 1 }, NOW),
    );
    expect(r.error).toContain("indisponível");
  });
});

describe("computePricing — quantidade", () => {
  it("multiplica o unitário pela quantidade", () => {
    const b = ok(computePricing(SALUS, { quantity: 3, paymentMethod: "pix", installments: 1 }, NOW));

    expect(b.subtotalCents).toBe(39700 * 3);
    expect(b.totalCents).toBe(39700 * 3);
  });

  it("recusa quantidade acima do máximo", () => {
    const r = erro(computePricing(SALUS, { quantity: 11, paymentMethod: "pix", installments: 1 }, NOW));
    expect(r.error).toContain("10");
  });

  it.each([0, -1])("recusa quantidade %s", (q) => {
    erro(computePricing(SALUS, { quantity: q, paymentMethod: "pix", installments: 1 }, NOW));
  });
});

describe("computePricing — cupom", () => {
  it("percentual desconta sobre o subtotal, não sobre o unitário", () => {
    const b = ok(
      computePricing(
        SALUS,
        { quantity: 2, paymentMethod: "pix", installments: 1, coupon: cupom({ discountValue: 10 }) },
        NOW,
      ),
    );

    expect(b.subtotalCents).toBe(79400);
    expect(b.discountCents).toBe(7940);
    expect(b.totalCents).toBe(71460);
  });

  it("valor fixo desconta em centavos", () => {
    const b = ok(
      computePricing(
        SALUS,
        {
          quantity: 1,
          paymentMethod: "pix",
          installments: 1,
          coupon: cupom({ discountType: "fixed", discountValue: 9700 }),
        },
        NOW,
      ),
    );

    expect(b.discountCents).toBe(9700);
    expect(b.totalCents).toBe(30000);
  });

  it("desconto maior que o subtotal não vira troco — trava no subtotal", () => {
    const r = computePricing(
      SALUS,
      {
        quantity: 1,
        paymentMethod: "pix",
        installments: 1,
        coupon: cupom({ discountType: "fixed", discountValue: 99999 }),
      },
      NOW,
    );

    // Zera o valor, e valor zero não é cobrança válida.
    expect(r.ok).toBe(false);
  });

  it("o parcelamento incide sobre o valor JÁ com desconto", () => {
    const b = ok(
      computePricing(
        SALUS,
        {
          quantity: 1,
          paymentMethod: "credit_card",
          installments: 12,
          coupon: cupom({ discountValue: 50 }),
        },
        NOW,
      ),
    );

    expect(b.netCents).toBe(19850);
    expect(b.installmentCents).toBe(installmentAmount(19850, 0.0292, 12));
  });

  it.each([
    ["inativo", cupom({ isActive: false }), "inválido"],
    ["esgotado", cupom({ maxUses: 5, usedCount: 5 }), "esgotado"],
    ["expirado", cupom({ validUntil: "2026-08-01T00:00:00.000Z" }), "expirado"],
  ])("recusa cupom %s", (_label, c, esperado) => {
    const r = erro(
      computePricing(SALUS, { quantity: 1, paymentMethod: "pix", installments: 1, coupon: c }, NOW),
    );
    expect(r.error.toLowerCase()).toContain(esperado);
  });

  it("aceita cupom com validade ainda no futuro", () => {
    const b = ok(
      computePricing(
        SALUS,
        {
          quantity: 1,
          paymentMethod: "pix",
          installments: 1,
          coupon: cupom({ validUntil: "2026-12-31T00:00:00.000Z" }),
        },
        NOW,
      ),
    );
    expect(b.discountCents).toBeGreaterThan(0);
  });
});

describe("couponRejection / discountFor", () => {
  it("cupom válido não tem motivo de recusa", () => {
    expect(couponRejection(cupom(), NOW)).toBeNull();
  });

  it("desconto nunca passa do subtotal", () => {
    expect(discountFor(cupom({ discountType: "fixed", discountValue: 999999 }), 1000)).toBe(1000);
  });

  it("percentual de 100 zera o subtotal", () => {
    expect(discountFor(cupom({ discountValue: 100 }), 39700)).toBe(39700);
  });
});

describe("buildInstallmentOptions", () => {
  it("gera uma opção por parcela até o máximo da oferta", () => {
    const opts = buildInstallmentOptions(SALUS, 39700);
    expect(opts).toHaveLength(12);
    expect(opts[0].installments).toBe(1);
    expect(opts[11].installments).toBe(12);
  });

  it("marca quais têm juros e bate com o valor cobrado", () => {
    const opts = buildInstallmentOptions(SALUS, 39700);

    expect(opts[0].hasInterest).toBe(false);
    expect(opts[0].totalCents).toBe(39700);
    expect(opts[11].hasInterest).toBe(true);
    expect(opts[11].installmentCents).toBe(3969);
    expect(opts[11].totalCents).toBe(47628);
  });

  it("a opção da vitrine é a mesma coisa que o cálculo da cobrança", () => {
    // Se estas duas divergirem, a tela anuncia um valor e a fatura chega outro.
    const opts = buildInstallmentOptions(SALUS, 39700);
    for (const o of opts) {
      const b = ok(
        computePricing(
          SALUS,
          { quantity: 1, paymentMethod: "credit_card", installments: o.installments },
          NOW,
        ),
      );
      expect(b.totalCents).toBe(o.totalCents);
      expect(b.installmentCents).toBe(o.installmentCents);
    }
  });
});
