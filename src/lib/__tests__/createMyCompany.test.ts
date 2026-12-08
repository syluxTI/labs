import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { formatBRLInput, parseBRLInteger, parseBRLNumber } from "@/lib/createMyCompany";

// Máscara monetária dos diálogos de empresa (BRL-310), estilo bancário: os
// dígitos entram pela direita (centavos) e vírgula/ponto aparecem a cada
// tecla; o parse aceita o valor em qualquer estágio da digitação.

describe("formatBRLInput", () => {
  it("dígitos entram pela direita, com vírgula e ponto ao vivo", () => {
    expect(formatBRLInput("2")).toBe("0,02");
    expect(formatBRLInput("20")).toBe("0,20");
    expect(formatBRLInput("200")).toBe("2,00");
    expect(formatBRLInput("20000")).toBe("200,00");
    expect(formatBRLInput("2000000")).toBe("20.000,00");
    expect(formatBRLInput("200000000")).toBe("2.000.000,00");
  });

  it("reaplicar sobre o próprio valor mascarado é estável", () => {
    expect(formatBRLInput("20.000,00")).toBe("20.000,00");
    expect(formatBRLInput(formatBRLInput("12345"))).toBe(formatBRLInput("12345"));
  });

  it("ignora caracteres não numéricos e zeros à esquerda", () => {
    expect(formatBRLInput("R$ 1500abc")).toBe("15,00");
    expect(formatBRLInput("007")).toBe("0,07");
    expect(formatBRLInput("0")).toBe("");
    expect(formatBRLInput("")).toBe("");
  });
});

describe("parseBRLNumber", () => {
  it("lê valores mascarados (ponto de milhar, vírgula decimal)", () => {
    expect(parseBRLNumber("20.000,00")).toBe(20000);
    expect(parseBRLNumber("20.000")).toBe(20000);
    expect(parseBRLNumber("2.000.000")).toBe(2000000);
    expect(parseBRLNumber("150.000,50")).toBe(150000.5);
  });

  it("mantém ponto decimal quando não é agrupamento de milhar", () => {
    expect(parseBRLNumber("20.5")).toBe(20.5);
    expect(parseBRLNumber("150000.50")).toBe(150000.5);
    expect(parseBRLNumber("150000")).toBe(150000);
  });

  it("vazio → null; texto sem dígitos vira 0 (bloqueado pelo canSubmit > 0)", () => {
    expect(parseBRLNumber("")).toBeNull();
    expect(parseBRLNumber("abc")).toBe(0);
  });
});

describe("parseBRLInteger", () => {
  it("descarta os centavos — o banco guarda reais inteiros", () => {
    expect(parseBRLInteger("20.000,00")).toBe(20000);
    expect(parseBRLInteger("20.000,90")).toBe(20000);
    expect(parseBRLInteger("0,99")).toBe(0);
    expect(parseBRLInteger("")).toBeNull();
  });
});
