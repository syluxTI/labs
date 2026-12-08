import { describe, expect, it } from "vitest";
// Regra que decide quem ganha acesso pago. Mora em supabase/functions mas é
// pura, então roda no vitest — e o vitest é o que o CI de fato executa.
import {
  computeExpiresAt,
  decideFulfillment,
  type FulfillmentDecision,
  type FulfillmentOffer,
} from "../../supabase/functions/_shared/checkout-fulfillment.ts";
import {
  formatCpf,
  isValidCnpj,
  isValidCpf,
  isValidCpfOrCnpj,
  onlyDigits,
} from "../../supabase/functions/_shared/cpf.ts";

const NOW = "2026-08-11T12:00:00.000Z";

// O projeto roda com strictNullChecks off, então o TS não estreita a união
// discriminada sozinho. Estes dois helpers afirmam o ramo em runtime (falhando
// o teste se vier o errado) e dão o tipo certo pro resto da asserção.
function recusa(d: FulfillmentDecision): Extract<FulfillmentDecision, { grant: false }> {
  if (d.grant) throw new Error("esperava recusa, veio liberação");
  return d as Extract<FulfillmentDecision, { grant: false }>;
}

function liberacao(d: FulfillmentDecision): Extract<FulfillmentDecision, { grant: true }> {
  if (!d.grant) throw new Error("esperava liberação, veio recusa");
  return d as Extract<FulfillmentDecision, { grant: true }>;
}

const offerComPrazo: FulfillmentOffer = {
  grants: [{ product: "match", planId: "match:standard" }],
  accessDays: 365,
};

const offerSemPrazo: FulfillmentOffer = {
  grants: [{ product: "match", planId: "match:standard" }],
  accessDays: null,
};

// Programa: o caso que motivou a lista. IRON libera três produtos numa compra.
const offerPrograma: FulfillmentOffer = {
  grants: [
    { product: "core", planId: "core:standard" },
    { product: "match", planId: "match:standard" },
    { product: "maestro", planId: "maestro:pro" },
  ],
  accessDays: 365,
};

describe("decideFulfillment", () => {
  it("libera quando a re-consulta na pagar.me diz paid", () => {
    const d = liberacao(
      decideFulfillment({ remoteStatus: "paid", localStatus: "pending" }, offerComPrazo, NOW),
    );

    expect(d.grants).toEqual([{ product: "match", planId: "match:standard" }]);
  });

  it("libera TODOS os produtos do programa numa compra só", () => {
    const d = liberacao(
      decideFulfillment({ remoteStatus: "paid", localStatus: "pending" }, offerPrograma, NOW),
    );

    expect(d.grants.map((g) => g.product)).toEqual(["core", "match", "maestro"]);
    // O prazo é do programa, não de cada produto: todos expiram junto.
    expect(d.expiresAt).toBe("2027-08-11T12:00:00.000Z");
  });

  it("oferta paga que não define nenhum produto não libera nada — e não vira falha", () => {
    const d = recusa(
      decideFulfillment(
        { remoteStatus: "paid", localStatus: "pending" },
        { grants: [], accessDays: 365 },
        NOW,
      ),
    );

    expect(d.reason).toContain("nenhum produto");
    // O dinheiro entrou: marcar failed esconderia uma compra real que precisa
    // ser resolvida na mão.
    expect(d.markFailed).toBe(false);
  });

  it.each(["pending", "waiting_payment", "processing"])(
    "não libera enquanto o pedido está %s",
    (status) => {
      const d = decideFulfillment({ remoteStatus: status, localStatus: "pending" }, offerComPrazo, NOW);
      expect(d.grant).toBe(false);
    },
  );

  it.each(["failed", "canceled", "payment_failed"])(
    "não libera e marca falha quando o pedido está %s",
    (status) => {
      const d = recusa(
        decideFulfillment({ remoteStatus: status, localStatus: "pending" }, offerComPrazo, NOW),
      );
      expect(d.markFailed).toBe(true);
    },
  );

  it("re-consulta sem resposta não libera E não marca falha — indisponibilidade não apaga compra", () => {
    for (const remoteStatus of [null, undefined, ""]) {
      const d = recusa(
        decideFulfillment({ remoteStatus, localStatus: "pending" }, offerComPrazo, NOW),
      );
      expect(d.markFailed).toBe(false);
    }
  });

  it("pedido já pago não libera de novo — a pagar.me reenvia webhooks", () => {
    const d = recusa(
      decideFulfillment({ remoteStatus: "paid", localStatus: "paid" }, offerComPrazo, NOW),
    );

    expect(d.reason).toContain("já liberado");
    expect(d.markFailed).toBe(false);
  });

  it("reentrega tardia de pedido pago não vira falha só porque veio um status estranho", () => {
    const d = recusa(
      decideFulfillment({ remoteStatus: "canceled", localStatus: "paid" }, offerComPrazo, NOW),
    );
    expect(d.markFailed).toBe(false);
  });

  it("aceita o status em maiúsculas", () => {
    const d = decideFulfillment({ remoteStatus: "PAID", localStatus: "pending" }, offerComPrazo, NOW);
    expect(d.grant).toBe(true);
  });

  it("access_days vira expires_at contado a partir de agora", () => {
    const d = liberacao(
      decideFulfillment({ remoteStatus: "paid", localStatus: "pending" }, offerComPrazo, NOW),
    );
    expect(d.expiresAt).toBe("2027-08-11T12:00:00.000Z");
  });

  it("oferta sem access_days concede acesso sem prazo", () => {
    const d = liberacao(
      decideFulfillment({ remoteStatus: "paid", localStatus: "pending" }, offerSemPrazo, NOW),
    );
    expect(d.expiresAt).toBeNull();
  });
});

describe("computeExpiresAt", () => {
  it("soma os dias em cima do instante informado", () => {
    expect(computeExpiresAt(30, NOW)).toBe("2026-09-10T12:00:00.000Z");
  });

  it("null, zero e negativo viram acesso sem prazo", () => {
    expect(computeExpiresAt(null, NOW)).toBeNull();
    expect(computeExpiresAt(0, NOW)).toBeNull();
    expect(computeExpiresAt(-5, NOW)).toBeNull();
  });

  it("data de referência inválida não gera expiração inventada", () => {
    expect(computeExpiresAt(30, "não é data")).toBeNull();
  });
});

describe("isValidCpf", () => {
  it.each(["390.533.447-05", "39053344705", "111.444.777-35"])("aceita CPF válido (%s)", (cpf) => {
    expect(isValidCpf(cpf)).toBe(true);
  });

  it("recusa CPF com dígito verificador errado", () => {
    expect(isValidCpf("390.533.447-06")).toBe(false);
    expect(isValidCpf("111.444.777-30")).toBe(false);
  });

  it.each(["111.111.111-11", "000.000.000-00", "99999999999"])(
    "recusa repetido (%s) — passa na conta do DV mas não é CPF",
    (cpf) => {
      expect(isValidCpf(cpf)).toBe(false);
    },
  );

  it("recusa tamanho errado, vazio e nulo", () => {
    expect(isValidCpf("3905334470")).toBe(false);
    expect(isValidCpf("390533447051")).toBe(false);
    expect(isValidCpf("")).toBe(false);
    expect(isValidCpf(null)).toBe(false);
    expect(isValidCpf(undefined)).toBe(false);
  });
});

describe("isValidCnpj / isValidCpfOrCnpj", () => {
  it.each(["11.222.333/0001-81", "11222333000181"])("aceita CNPJ válido (%s)", (cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(true);
  });

  it("recusa CNPJ com dígito verificador errado", () => {
    expect(isValidCnpj("11.222.333/0001-80")).toBe(false);
    expect(isValidCnpj("11.222.333/0001-91")).toBe(false);
  });

  it("recusa CNPJ repetido e tamanho errado", () => {
    expect(isValidCnpj("11.111.111/1111-11")).toBe(false);
    expect(isValidCnpj("1122233300018")).toBe(false);
    expect(isValidCnpj("")).toBe(false);
    expect(isValidCnpj(null)).toBe(false);
  });

  it("isValidCpfOrCnpj decide pelo tamanho — o campo do checkout é 'CPF ou CNPJ'", () => {
    expect(isValidCpfOrCnpj("390.533.447-05")).toBe(true);
    expect(isValidCpfOrCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCpfOrCnpj("390.533.447-06")).toBe(false);
    expect(isValidCpfOrCnpj("11.222.333/0001-80")).toBe(false);
    // 12 ou 13 dígitos não é nem CPF nem CNPJ.
    expect(isValidCpfOrCnpj("123456789012")).toBe(false);
  });
});

describe("onlyDigits / formatCpf", () => {
  it("onlyDigits tira máscara e texto", () => {
    expect(onlyDigits("390.533.447-05")).toBe("39053344705");
    expect(onlyDigits(null)).toBe("");
  });

  it("formatCpf aplica a máscara", () => {
    expect(formatCpf("39053344705")).toBe("390.533.447-05");
  });

  it("formatCpf devolve a entrada crua quando não dá pra formatar", () => {
    expect(formatCpf("123")).toBe("123");
  });
});
