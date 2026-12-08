// Invariantes das definições de campos do form de onboarding (fase 4
// ClickSign). IDs são as chaves do jsonb gravado em
// automations.onboarding_form_responses — duplicata ou renomeação quebra
// dados. TODA pergunta visível é obrigatória; os campos do
// REQUIRED_BY_PRODUCT do onboarding-form-submit têm que existir e ser
// incondicionais (senão o submit 200 do front vira "invalid" no servidor).

import { describe, expect, it } from "vitest";
import {
  IRON_SECTIONS,
  SECTIONS_BY_PRODUCT,
  VANGUARD_SECTIONS,
  displayFieldValue,
  isFieldVisible,
  isValidCPF,
  maskFieldValue,
  normalizeFieldValue,
  validateField,
  type FieldDef,
} from "../onboarding-fields";

// Espelho de REQUIRED_BY_PRODUCT em
// supabase/functions/onboarding-form-submit/index.ts — manter em sincronia.
const REQUIRED_BY_PRODUCT: Record<string, string[]> = {
  iron: ["nome_completo", "whatsapp", "email", "cpf", "nome_empresa", "cnpj"],
  vanguard: ["nome_completo", "whatsapp", "email", "nome_empresa", "cnpj"],
};

function allFields(produto: string): FieldDef[] {
  return SECTIONS_BY_PRODUCT[produto].flatMap((s) => s.fields);
}

describe("onboarding-fields", () => {
  it("expõe os dois produtos", () => {
    expect(SECTIONS_BY_PRODUCT.iron).toBe(IRON_SECTIONS);
    expect(SECTIONS_BY_PRODUCT.vanguard).toBe(VANGUARD_SECTIONS);
  });

  it.each(["iron", "vanguard"])("%s: ids únicos", (produto) => {
    const ids = allFields(produto).map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(["iron", "vanguard"])(
    "%s: todo campo obrigatório do servidor existe e é incondicional",
    (produto) => {
      const fields = allFields(produto);
      for (const id of REQUIRED_BY_PRODUCT[produto]) {
        const field = fields.find((f) => f.id === id);
        expect(field, `campo ${id} ausente`).toBeDefined();
        // Todo campo visível é obrigatório no front; o do servidor não pode
        // ser condicional: ficaria invisível e impossível de preencher,
        // travando o submit no servidor.
        expect(field?.showIf, `campo ${id} obrigatório com showIf`).toBeUndefined();
      }
    },
  );

  it.each(["iron", "vanguard"])("%s: showIf sempre aponta para campo existente", (produto) => {
    const fields = allFields(produto);
    const ids = new Set(fields.map((f) => f.id));
    for (const f of fields) {
      if (f.showIf) {
        expect(ids.has(f.showIf.field), `showIf de ${f.id} aponta para ${f.showIf.field}`).toBe(true);
      }
    }
  });

  it.each(["iron", "vanguard"])("%s: select/radio/dropdown têm options; file tem uploadKind", (produto) => {
    for (const f of allFields(produto)) {
      if (f.type === "select" || f.type === "radio" || f.type === "dropdown") {
        expect(f.options?.length, `${f.id} sem options`).toBeGreaterThan(0);
      }
      if (f.type === "file") {
        expect(f.uploadKind, `${f.id} sem uploadKind`).toBeDefined();
      }
    }
  });

  it("prefillKeys usam apenas chaves que o contexto devolve", () => {
    const allowed = new Set(["nome", "email", "whatsapp", "empresa", "cnpj"]);
    for (const produto of ["iron", "vanguard"]) {
      for (const f of allFields(produto)) {
        if (f.prefillKey) {
          expect(allowed.has(f.prefillKey), `${f.id} prefillKey ${f.prefillKey}`).toBe(true);
        }
      }
    }
  });

  it.each(["iron", "vanguard"])("%s: showIf usa anyOf com valores das options do campo alvo", (produto) => {
    const fields = allFields(produto);
    for (const f of fields) {
      if (!f.showIf) continue;
      const target = fields.find((t) => t.id === f.showIf!.field);
      expect(f.showIf.anyOf.length, `${f.id} showIf sem anyOf`).toBeGreaterThan(0);
      for (const v of f.showIf.anyOf) {
        expect(target?.options, `${f.id} depende de ${f.showIf!.field} sem options`).toContain(v);
      }
    }
  });

  // ─── Checagens reutilizadas dos cadastros de empresa/usuário ───────────

  const cnpjField: FieldDef = { id: "cnpj", label: "CNPJ", type: "text", format: "cnpj" };
  const cpfField: FieldDef = { id: "cpf", label: "CPF", type: "text", format: "cpf" };
  const phoneField: FieldDef = { id: "whatsapp", label: "WhatsApp", type: "tel", format: "phone" };
  const emailField: FieldDef = { id: "email", label: "E-mail", type: "email", format: "email" };
  const plainField: FieldDef = { id: "hobbies", label: "Hobbies", type: "textarea" };

  it("toda pergunta é obrigatória: vazio reprova em qualquer campo", () => {
    for (const f of [cnpjField, cpfField, phoneField, emailField, plainField]) {
      expect(validateField(f, "")).toBe("Este campo é obrigatório.");
      expect(validateField(f, "   ")).toBe("Este campo é obrigatório.");
    }
    expect(validateField(plainField, "qualquer coisa")).toBeNull();
  });

  it("CNPJ: máscara do cadastro de empresa + 14 dígitos", () => {
    expect(maskFieldValue(cnpjField, "66955150000167")).toBe("66.955.150/0001-67");
    expect(validateField(cnpjField, "66.955.150/0001-67")).toBeNull();
    expect(validateField(cnpjField, "669551500001")).toMatch(/CNPJ inválido/);
    expect(normalizeFieldValue(cnpjField, "66.955.150/0001-67")).toBe("66955150000167");
  });

  it("CPF: máscara + dígitos verificadores", () => {
    expect(isValidCPF("529.982.247-25")).toBe(true);
    expect(isValidCPF("529.982.247-24")).toBe(false);
    expect(isValidCPF("111.111.111-11")).toBe(false);
    expect(maskFieldValue(cpfField, "52998224725")).toBe("529.982.247-25");
    expect(validateField(cpfField, "529.982.247-25")).toBeNull();
    expect(validateField(cpfField, "123")).toMatch(/CPF inválido/);
    expect(normalizeFieldValue(cpfField, "529.982.247-25")).toBe("52998224725");
  });

  it("telefone: máscara BR + E.164 no storage (padrão do cadastro)", () => {
    expect(maskFieldValue(phoneField, "61983859034")).toBe("(61) 98385-9034");
    expect(validateField(phoneField, "(61) 98385-9034")).toBeNull();
    expect(validateField(phoneField, "6198")).toMatch(/Telefone inválido/);
    expect(normalizeFieldValue(phoneField, "(61) 98385-9034")).toBe("+5561983859034");
  });

  it("e-mail: mesma checagem do cadastro de usuário, minúsculo no storage", () => {
    expect(validateField(emailField, "Cliente@Empresa.com.br")).toBeNull();
    expect(validateField(emailField, "sem-arroba")).toBe("E-mail inválido.");
    expect(normalizeFieldValue(emailField, " Cliente@Empresa.com.br ")).toBe("cliente@empresa.com.br");
  });

  const cepField: FieldDef = { id: "cep", label: "CEP", type: "text", format: "cep" };
  const rgField: FieldDef = { id: "rg", label: "RG", type: "text", format: "rg" };
  const inteiroField: FieldDef = { id: "qtd_colaboradores", label: "Colaboradores", type: "number", format: "inteiro" };
  const moedaField: FieldDef = { id: "faturamento_ultimo_ano", label: "Faturamento", type: "text", format: "moeda" };

  it("CEP: máscara 00000-000, limite de 8 dígitos, só dígitos no storage", () => {
    expect(maskFieldValue(cepField, "01310100")).toBe("01310-100");
    expect(maskFieldValue(cepField, "013101009999")).toBe("01310-100");
    expect(validateField(cepField, "01310-100")).toBeNull();
    expect(validateField(cepField, "01310")).toMatch(/CEP inválido/);
    expect(normalizeFieldValue(cepField, "01310-100")).toBe("01310100");
  });

  it("RG: máscara 00.000.000-0 (aceita X final), limite de 9 caracteres", () => {
    expect(maskFieldValue(rgField, "123456789")).toBe("12.345.678-9");
    expect(maskFieldValue(rgField, "12345678x")).toBe("12.345.678-X");
    expect(maskFieldValue(rgField, "12345678901234")).toBe("12.345.678-9");
    expect(normalizeFieldValue(rgField, "12.345.678-9")).toBe("123456789");
  });

  it("inteiro: só dígitos no front (onlyDigits do cadastro)", () => {
    expect(maskFieldValue(inteiroField, "abc42x")).toBe("42");
    expect(maskFieldValue(inteiroField, "42")).toBe("42");
    expect(validateField(inteiroField, "42")).toBeNull();
  });

  it("moeda: máscara bancária do cadastro de empresa, reais inteiros no storage", () => {
    expect(maskFieldValue(moedaField, "2")).toBe("0,02");
    expect(maskFieldValue(moedaField, "2000000")).toBe("20.000,00");
    expect(maskFieldValue(moedaField, "abc")).toBe("");
    expect(validateField(moedaField, "20.000,00")).toBeNull();
    expect(normalizeFieldValue(moedaField, "20.000,90")).toBe("20000");
  });
});

// A aba Onboarding do Hub (admin/CS) relê o jsonb já normalizado e o devolve
// mascarado para exibir/editar: display(normalize(x)) tem que voltar ao que o
// cliente digitou, senão o CS edita em cima de "+5561..." ou "20000".
describe("displayFieldValue (round-trip do storage → tela)", () => {
  const cases: Array<[FieldDef, string]> = [
    [{ id: "cnpj", label: "CNPJ", type: "text", format: "cnpj" }, "12.345.678/0001-95"],
    [{ id: "cpf", label: "CPF", type: "text", format: "cpf" }, "529.982.247-25"],
    [{ id: "cep", label: "CEP", type: "text", format: "cep" }, "70000-000"],
    [{ id: "rg", label: "RG", type: "text", format: "rg" }, "12.345.678-9"],
    [{ id: "whatsapp", label: "WhatsApp", type: "tel", format: "phone" }, "(61) 98385-9034"],
  ];

  it.each(cases)("$1 volta mascarado", (field, digitado) => {
    expect(displayFieldValue(field, normalizeFieldValue(field, digitado))).toBe(digitado);
  });

  const moedaField: FieldDef = { id: "faturamento", label: "Faturamento", type: "text", format: "moeda" };

  it("moeda: reais inteiros do storage voltam com a máscara bancária", () => {
    // normalize descarta os centavos por decisão do cadastro ("20.000,90" → 20000).
    expect(normalizeFieldValue(moedaField, "20.000,90")).toBe("20000");
    expect(displayFieldValue(moedaField, "20000")).toBe("20.000,00");
    expect(displayFieldValue(moedaField, "0")).toBe("0,00");
  });

  it("vazio e campo sem formato passam direto", () => {
    const plain: FieldDef = { id: "hobbies", label: "Hobbies", type: "textarea" };
    expect(displayFieldValue(plain, "correr, ler")).toBe("correr, ler");
    expect(displayFieldValue(plain, "")).toBe("");
    expect(displayFieldValue(moedaField, "")).toBe("");
  });
});

describe("isFieldVisible", () => {
  const conjuge: FieldDef = {
    id: "nome_conjuge",
    label: "Nome do cônjuge",
    type: "text",
    showIf: { field: "estado_civil", anyOf: ["Casado(a)", "União estável"] },
  };

  it("campo sem showIf é sempre visível", () => {
    expect(isFieldVisible({ id: "x", label: "X", type: "text" }, {})).toBe(true);
  });

  it("respeita a condição, inclusive com a resposta ausente", () => {
    expect(isFieldVisible(conjuge, { estado_civil: "Casado(a)" })).toBe(true);
    expect(isFieldVisible(conjuge, { estado_civil: "Solteiro(a)" })).toBe(false);
    expect(isFieldVisible(conjuge, {})).toBe(false);
  });
});
