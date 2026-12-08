import { describe, expect, it } from "vitest";
// Sanitização das respostas da LP. `pagarme-create-order` é público e sem
// autenticação, então este módulo é a fronteira entre a internet e uma coluna
// JSONB — os limites aqui são o que impede um POST de virar uma linha de
// megabytes no banco.
import {
  MAX_ARRAY_ITEMS,
  MAX_KEYS,
  MAX_KEY_LENGTH,
  MAX_TOTAL_BYTES,
  MAX_VALUE_LENGTH,
  sanitizeLpAnswers,
} from "../../supabase/functions/_shared/lp-answers.ts";
import { lpAnswersToText } from "@/lib/export-csv";

describe("sanitizeLpAnswers", () => {
  it("passa as respostas normais de um formulário de LP", () => {
    expect(
      sanitizeLpAnswers({
        faturamento: "500k-1m",
        funcionarios: "25",
        maior_desafio: "vendas",
        utm_source: "meta",
      }),
    ).toEqual({
      faturamento: "500k-1m",
      funcionarios: "25",
      maior_desafio: "vendas",
      utm_source: "meta",
    });
  });

  it("número e booleano viram texto; objeto e função são descartados", () => {
    expect(
      sanitizeLpAnswers({
        idade: 42,
        aceita: true,
        aninhado: { a: 1 },
        nulo: null,
      }),
    ).toEqual({ idade: "42", aceita: "true" });
  });

  it("múltipla escolha vira lista de texto", () => {
    expect(sanitizeLpAnswers({ areas: ["vendas", "marketing"] })).toEqual({
      areas: ["vendas", "marketing"],
    });
  });

  it("descarta os campos que o próprio checkout já trata", () => {
    // Se viessem, seriam uma segunda cópia — possivelmente divergente — do que
    // o comprador confirmou no formulário de pagamento.
    expect(
      sanitizeLpAnswers({
        name: "Rodrigo",
        email: "r@beta.com",
        TEL: "11987654321",
        cpf: "39053344705",
        cupom: "BLACK",
        faturamento: "1m+",
      }),
    ).toEqual({ faturamento: "1m+" });
  });

  it("nada aproveitável vira null, não objeto vazio", () => {
    // NULL na coluna diz "não respondeu"; {} parece resposta e não é.
    expect(sanitizeLpAnswers({})).toBeNull();
    expect(sanitizeLpAnswers({ vazio: "", so_espaco: "   " })).toBeNull();
    expect(sanitizeLpAnswers({ name: "Rodrigo" })).toBeNull();
  });

  it("entrada que nem é objeto vira null", () => {
    expect(sanitizeLpAnswers(null)).toBeNull();
    expect(sanitizeLpAnswers(undefined)).toBeNull();
    expect(sanitizeLpAnswers("string solta")).toBeNull();
    expect(sanitizeLpAnswers(42)).toBeNull();
    expect(sanitizeLpAnswers(["a", "b"])).toBeNull();
  });

  // ── Os limites: é por isso que este módulo existe ─────────────────────────

  it("para de aceitar chaves depois do teto", () => {
    const bomba: Record<string, string> = {};
    for (let i = 0; i < MAX_KEYS + 50; i++) bomba[`campo_${i}`] = "x";

    expect(Object.keys(sanitizeLpAnswers(bomba) ?? {})).toHaveLength(MAX_KEYS);
  });

  it("trunca chave e valor gigantes em vez de descartar a resposta", () => {
    const out = sanitizeLpAnswers({
      ["k".repeat(500)]: "v".repeat(5_000),
    })!;

    const [key] = Object.keys(out);
    expect(key).toHaveLength(MAX_KEY_LENGTH);
    expect(out[key]).toHaveLength(MAX_VALUE_LENGTH);
  });

  it("corta lista de múltipla escolha absurda", () => {
    const out = sanitizeLpAnswers({
      areas: Array.from({ length: MAX_ARRAY_ITEMS + 100 }, (_, i) => `op${i}`),
    })!;

    expect(out.areas).toHaveLength(MAX_ARRAY_ITEMS);
  });

  it("respeita o teto total mesmo com todos os campos no limite", () => {
    // O pior caso legítimo: 40 chaves com 500 caracteres cada — ~22 KB, bem
    // acima do teto. Tem que caber, e sem devolver null (algo se aproveita).
    const bomba: Record<string, string> = {};
    for (let i = 0; i < MAX_KEYS; i++) bomba[`campo_${i}`] = "v".repeat(MAX_VALUE_LENGTH);

    const out = sanitizeLpAnswers(bomba)!;
    expect(out).not.toBeNull();
    expect(new TextEncoder().encode(JSON.stringify(out)).length).toBeLessThanOrEqual(MAX_TOTAL_BYTES);
    // Descartou o excedente, não o conteúdo todo.
    expect(Object.keys(out).length).toBeGreaterThan(0);
    expect(Object.keys(out).length).toBeLessThan(MAX_KEYS);
  });

  it("acentuação conta bytes, não caracteres, no teto total", () => {
    const bomba: Record<string, string> = {};
    for (let i = 0; i < MAX_KEYS; i++) bomba[`campo_${i}`] = "ç".repeat(MAX_VALUE_LENGTH);

    const out = sanitizeLpAnswers(bomba)!;
    expect(new TextEncoder().encode(JSON.stringify(out)).length).toBeLessThanOrEqual(MAX_TOTAL_BYTES);
  });
});

describe("lpAnswersToText", () => {
  it("achata para uma célula só da planilha", () => {
    expect(
      lpAnswersToText({ faturamento: "500k-1m", areas: ["vendas", "marketing"] }),
    ).toBe("faturamento: 500k-1m | areas: vendas, marketing");
  });

  it("sem respostas, célula vazia — não 'null'", () => {
    expect(lpAnswersToText(null)).toBe("");
  });
});
