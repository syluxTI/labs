import { describe, expect, it } from "vitest";
// Cliente pagar.me do checkout público. Vive em supabase/functions mas não tem
// nada de Deno no topo do módulo, então importa limpo aqui — mesmo arranjo de
// `pick-primary-conference-record.test.ts`. Isso importa: o CI roda vitest, e
// não roda os testes Deno de supabase/functions.
import {
  authHeader,
  buildOrderPayload,
  buildPixOrderPayload,
  createPixOrder,
  extractCharge,
  extractPixCharge,
  getOrder,
  PAGARME_PROD_BASE,
  PAGARME_SANDBOX_BASE,
  resolveBaseUrl,
  type FetchLike,
} from "../../supabase/functions/_shared/pagarme.ts";

const SK_TEST = "sk_test_abc123";
const SK_LIVE = "sk_live_super_secreta";

interface Call {
  url: string;
  init?: { method?: string; headers?: Record<string, string>; body?: string };
}

/** Fetch falso injetável, guardando as chamadas pra inspeção depois. */
function mockFetch(responses: Array<{ ok?: boolean; status?: number; body: string }>) {
  const calls: Call[] = [];
  let i = 0;
  const fetchImpl: FetchLike = (url, init) => {
    calls.push({ url, init });
    const r = responses[Math.min(i++, responses.length - 1)];
    return Promise.resolve({
      ok: r.ok ?? true,
      status: r.status ?? 200,
      text: () => Promise.resolve(r.body),
    });
  };
  return { fetchImpl, calls };
}

const ORDER_OK = JSON.stringify({
  id: "or_ZdnB5BBCmYhk534R",
  status: "pending",
  amount: 250000,
  charges: [
    {
      id: "ch_d22356Jf4WuGr8no",
      status: "pending",
      payment_method: "pix",
      last_transaction: {
        qr_code: "00020101021226840014br.gov.bcb.pix2562pix-h.stone.com.br/pix/v2/e6157b05",
        qr_code_url: "https://api.pagar.me/core/v1/transactions/tran_3Y6P/qrcode?payment_method=pix",
        expires_at: "2026-08-11T04:43:47Z",
        status: "waiting_payment",
      },
    },
  ],
});

const baseInput = {
  amountCents: 250000,
  description: "Match Anual",
  code: "match-anual",
  customer: {
    name: "Tony Stark",
    email: "tony@avengers.com.br",
    document: "390.533.447-05",
    phone: "5521998765432",
  },
};

describe("buildPixOrderPayload", () => {
  it("mantém o valor em centavos, sem converter nada", () => {
    const payload = buildPixOrderPayload(baseInput) as Record<string, never>;
    const items = payload.items as unknown as Array<{ amount: number }>;
    expect(items[0].amount).toBe(250000);
  });

  it.each([0, -1, 12.5, Number.NaN])("recusa amountCents inválido (%s)", (amount) => {
    expect(() => buildPixOrderPayload({ ...baseInput, amountCents: amount as number })).toThrow(
      /amountCents/,
    );
  });

  it("marca payment_method pix e leva o expires_in", () => {
    const payload = buildPixOrderPayload({ ...baseInput, expiresIn: 900 });
    const payments = (payload as { payments: Array<{ payment_method: string; pix: { expires_in: number } }> })
      .payments;
    expect(payments[0].payment_method).toBe("pix");
    expect(payments[0].pix.expires_in).toBe(900);
  });

  it("manda customer.type junto sempre que há documento — sem ele a pagar.me recusa", () => {
    const payload = buildPixOrderPayload(baseInput);
    const customer = (payload as { customer: Record<string, unknown> }).customer;
    expect(customer.type).toBe("individual");
    // CPF vai só com dígitos, máscara removida.
    expect(customer.document).toBe("39053344705");
  });

  it("documento de 14 dígitos vira company/CNPJ — pessoa jurídica comprando", () => {
    const payload = buildPixOrderPayload({
      ...baseInput,
      customer: { ...baseInput.customer, document: "11.222.333/0001-81" },
    });
    const customer = (payload as { customer: Record<string, unknown> }).customer;

    expect(customer.type).toBe("company");
    expect(customer.document).toBe("11222333000181");
    expect(customer.document_type).toBe("CNPJ");
  });

  it("omite type e document quando o comprador não informou CPF", () => {
    const payload = buildPixOrderPayload({
      ...baseInput,
      customer: { ...baseInput.customer, document: "" },
    });
    const customer = (payload as { customer: Record<string, unknown> }).customer;
    expect(customer.document).toBeUndefined();
    expect(customer.type).toBeUndefined();
  });

  it("quebra o telefone em country/area/number descartando o 55 da frente", () => {
    const payload = buildPixOrderPayload(baseInput);
    const phones = (payload as { customer: { phones: { mobile_phone: Record<string, string> } } })
      .customer.phones;
    expect(phones.mobile_phone).toEqual({
      country_code: "55",
      area_code: "21",
      number: "998765432",
    });
  });

  it("omite phones quando o telefone não tem tamanho de número BR", () => {
    const payload = buildPixOrderPayload({
      ...baseInput,
      customer: { ...baseInput.customer, phone: "123" },
    });
    expect((payload as { customer: Record<string, unknown> }).customer.phones).toBeUndefined();
  });
});

describe("resolveBaseUrl", () => {
  it("chave sk_test_ cai no sandbox", () => {
    expect(resolveBaseUrl(SK_TEST)).toBe(PAGARME_SANDBOX_BASE);
  });

  it("qualquer outra chave cai em produção — prefixo estranho é tratado como chave real", () => {
    expect(resolveBaseUrl(SK_LIVE)).toBe(PAGARME_PROD_BASE);
    expect(resolveBaseUrl("sk_qualquercoisa")).toBe(PAGARME_PROD_BASE);
  });

  it("override explícito ganha das duas, sem barra sobrando no fim", () => {
    expect(resolveBaseUrl(SK_TEST, "https://exemplo.test/core/v5/")).toBe(
      "https://exemplo.test/core/v5",
    );
    expect(resolveBaseUrl(SK_LIVE, "https://exemplo.test/core/v5")).toBe(
      "https://exemplo.test/core/v5",
    );
  });

  it("override vazio ou só espaço é ignorado", () => {
    expect(resolveBaseUrl(SK_TEST, "   ")).toBe(PAGARME_SANDBOX_BASE);
    expect(resolveBaseUrl(SK_TEST, null)).toBe(PAGARME_SANDBOX_BASE);
  });
});

describe("authHeader", () => {
  it("usa Basic com a chave como usuário e SENHA VAZIA", () => {
    // O `:` final é o detalhe que quebra a integração inteira em silêncio.
    expect(authHeader(SK_TEST)).toBe(`Basic ${btoa("sk_test_abc123:")}`);
  });

  it("o header decodificado termina em dois-pontos", () => {
    const decoded = atob(authHeader(SK_TEST).replace("Basic ", ""));
    expect(decoded).toBe("sk_test_abc123:");
    expect(decoded.endsWith(":")).toBe(true);
  });
});

describe("createPixOrder", () => {
  it("faz POST em /orders na base resolvida pela chave", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: ORDER_OK }]);
    await createPixOrder(SK_TEST, baseInput, undefined, fetchImpl);

    expect(calls[0].url).toBe(`${PAGARME_SANDBOX_BASE}/orders`);
    expect(calls[0].init?.method).toBe("POST");
  });

  it("a chave secreta só aparece no header Authorization — nunca na URL nem no corpo", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: ORDER_OK }]);
    await createPixOrder(SK_LIVE, baseInput, undefined, fetchImpl);

    const { url, init } = calls[0];
    expect(url).not.toContain(SK_LIVE);
    expect(init?.body ?? "").not.toContain(SK_LIVE);
    expect(init?.headers?.Authorization).toContain("Basic ");
  });

  it("devolve o pedido parseado em caso de sucesso", async () => {
    const { fetchImpl } = mockFetch([{ body: ORDER_OK }]);
    const result = await createPixOrder(SK_TEST, baseInput, undefined, fetchImpl);

    expect(result.ok).toBe(true);
    expect(result.data?.id).toBe("or_ZdnB5BBCmYhk534R");
  });

  it("não-2xx volta como ok:false com status e corpo cru, sem lançar", async () => {
    const errorBody = JSON.stringify({ message: "Invalid parameters", errors: { document: ["inválido"] } });
    const { fetchImpl } = mockFetch([{ ok: false, status: 422, body: errorBody }]);
    const result = await createPixOrder(SK_TEST, baseInput, undefined, fetchImpl);

    expect(result.ok).toBe(false);
    expect(result.status).toBe(422);
    // O corpo cru precisa sobreviver: é ele que diz o que a pagar.me recusou.
    expect(result.raw).toContain("document");
  });

  it("queda de rede volta como ok:false com error, sem lançar", async () => {
    const fetchImpl: FetchLike = () => Promise.reject(new Error("network down"));
    const result = await createPixOrder(SK_TEST, baseInput, undefined, fetchImpl);

    expect(result.ok).toBe(false);
    expect(result.error).toContain("network");
  });

  it("valor inválido falha antes de qualquer chamada de rede", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: ORDER_OK }]);
    const result = await createPixOrder(SK_TEST, { ...baseInput, amountCents: 0 }, undefined, fetchImpl);

    expect(result.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("respeita o override de base URL", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: ORDER_OK }]);
    await createPixOrder(SK_TEST, baseInput, { baseUrl: "https://exemplo.test/core/v5" }, fetchImpl);

    expect(calls[0].url).toBe("https://exemplo.test/core/v5/orders");
  });
});

describe("getOrder", () => {
  it("faz GET no pedido com o id escapado", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: ORDER_OK }]);
    await getOrder(SK_TEST, "or_ZdnB5BBCmYhk534R", undefined, fetchImpl);

    expect(calls[0].url).toBe(`${PAGARME_SANDBOX_BASE}/orders/or_ZdnB5BBCmYhk534R`);
    expect(calls[0].init?.method).toBe("GET");
  });

  it("não manda corpo", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: ORDER_OK }]);
    await getOrder(SK_TEST, "or_1", undefined, fetchImpl);

    expect(calls[0].init?.body).toBeUndefined();
  });
});

describe("buildOrderPayload — cartão", () => {
  const cardInput = {
    ...baseInput,
    method: "credit_card" as const,
    card: { token: "token_abc123", installments: 12, statementDescriptor: "BRLLABS" },
  };

  it("manda card_token e parcelas — o número do cartão nunca chega aqui", () => {
    const payload = buildOrderPayload(cardInput);
    const pay = (payload as { payments: Array<Record<string, never>> }).payments[0] as unknown as {
      payment_method: string;
      credit_card: { installments: number; card_token: string; statement_descriptor: string };
    };

    expect(pay.payment_method).toBe("credit_card");
    expect(pay.credit_card.card_token).toBe("token_abc123");
    expect(pay.credit_card.installments).toBe(12);
    expect(pay.credit_card.statement_descriptor).toBe("BRLLABS");
  });

  it("o payload inteiro não contém nada parecido com um PAN", () => {
    // Regressão da regra de PCI: se algum dia alguém passar o número do cartão
    // por aqui, este teste cai.
    const serialized = JSON.stringify(buildOrderPayload(cardInput));
    expect(serialized).not.toMatch(/\d{13,19}/);
  });

  it("recusa cartão sem token", () => {
    expect(() =>
      buildOrderPayload({ ...cardInput, card: { token: "", installments: 1 } }),
    ).toThrow(/token/);
  });

  it.each([0, -3, 1.5])("recusa parcelamento inválido (%s)", (n) => {
    expect(() =>
      buildOrderPayload({ ...cardInput, card: { token: "token_x", installments: n as number } }),
    ).toThrow(/installments/);
  });

  it("valor enviado é um item fechado de quantity 1 — sem risco de divergir por arredondamento", () => {
    const payload = buildOrderPayload({ ...cardInput, amountCents: 47628 });
    const items = (payload as { items: Array<{ amount: number; quantity: number }> }).items;

    expect(items).toHaveLength(1);
    expect(items[0].amount).toBe(47628);
    expect(items[0].quantity).toBe(1);
  });
});

describe("buildOrderPayload — boleto", () => {
  it("gera due_at no futuro", () => {
    const payload = buildOrderPayload({ ...baseInput, method: "boleto", boleto: { dueDays: 3 } });
    const pay = (payload as { payments: Array<{ payment_method: string; boleto: { due_at: string } }> })
      .payments[0];

    expect(pay.payment_method).toBe("boleto");
    expect(new Date(pay.boleto.due_at).getTime()).toBeGreaterThan(Date.now());
  });

  it("dias inválidos caem no padrão em vez de gerar vencimento no passado", () => {
    const payload = buildOrderPayload({ ...baseInput, method: "boleto", boleto: { dueDays: -5 } });
    const pay = (payload as { payments: Array<{ boleto: { due_at: string } }> }).payments[0];

    expect(new Date(pay.boleto.due_at).getTime()).toBeGreaterThan(Date.now());
  });
});

describe("extractCharge", () => {
  it("lê url e linha digitável de um boleto", () => {
    const info = extractCharge({
      charges: [
        {
          id: "ch_1",
          status: "pending",
          payment_method: "boleto",
          last_transaction: {
            url: "https://pagar.me/boleto/1",
            line: "34191.79001 01043.510047",
            due_at: "2026-08-15T00:00:00Z",
          },
        },
      ],
    });

    expect(info?.paymentMethod).toBe("boleto");
    expect(info?.boletoUrl).toContain("boleto");
    expect(info?.boletoLine).toContain("34191");
    expect(info?.expiresAt).toBe("2026-08-15T00:00:00Z");
  });

  it("lê bandeira e últimos dígitos do cartão — e nada além disso", () => {
    const info = extractCharge({
      charges: [
        {
          id: "ch_2",
          status: "paid",
          payment_method: "credit_card",
          last_transaction: {
            installments: 12,
            card: { brand: "Visa", last_four_digits: "4485", holder_name: "Fulano" },
          },
        },
      ],
    });

    expect(info?.cardBrand).toBe("Visa");
    expect(info?.cardLastFour).toBe("4485");
    expect(info?.installments).toBe(12);
  });

  it("devolve null quando não há charge", () => {
    expect(extractCharge({ charges: [] })).toBeNull();
    expect(extractCharge(null)).toBeNull();
  });
});

describe("extractPixCharge", () => {
  it("acha qr_code e qr_code_url na primeira charge", () => {
    const info = extractPixCharge(JSON.parse(ORDER_OK));

    expect(info?.chargeId).toBe("ch_d22356Jf4WuGr8no");
    expect(info?.qrCode).toContain("br.gov.bcb.pix");
    expect(info?.qrCodeUrl).toContain("qrcode");
    expect(info?.expiresAt).toBe("2026-08-11T04:43:47Z");
  });

  it("devolve null — e não lança — quando não veio charge nenhuma", () => {
    expect(extractPixCharge({ id: "or_1", charges: [] })).toBeNull();
    expect(extractPixCharge({ id: "or_1" })).toBeNull();
    expect(extractPixCharge(null)).toBeNull();
    expect(extractPixCharge(undefined)).toBeNull();
  });

  it("campos ausentes viram null em vez de undefined solto", () => {
    const info = extractPixCharge({ charges: [{ id: "ch_1", status: "pending" }] });

    expect(info?.chargeId).toBe("ch_1");
    expect(info?.qrCode).toBeNull();
    expect(info?.qrCodeUrl).toBeNull();
    expect(info?.expiresAt).toBeNull();
  });
});
