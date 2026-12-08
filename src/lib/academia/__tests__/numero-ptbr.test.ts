import { describe, expect, it } from "vitest";
import { formatarNumeroPtBr, lerNumeroPtBr } from "@/lib/academia/numero-ptbr";

describe("lerNumeroPtBr", () => {
  // O caso que motivou o arquivo: a atividade de finanças pede "R$ 6,00" e
  // `Number("6,00")` é NaN — o aluno acertaria e levaria errado.
  it("lê o formato que o aluno brasileiro digita", () => {
    expect(lerNumeroPtBr("6,00")).toBe(6);
    expect(lerNumeroPtBr("1.234,56")).toBe(1234.56);
    expect(lerNumeroPtBr("18.000")).toBe(18);
  });

  it("aceita o que vem colado da tela: R$, %, espaços", () => {
    expect(lerNumeroPtBr("R$ 6,00")).toBe(6);
    expect(lerNumeroPtBr(" 42 % ")).toBe(42);
    expect(lerNumeroPtBr("R$ 1.500,50")).toBe(1500.5);
  });

  it("também lê o teclado numérico em inglês", () => {
    expect(lerNumeroPtBr("6.00")).toBe(6);
    expect(lerNumeroPtBr("1234.56")).toBe(1234.56);
    expect(lerNumeroPtBr("1,234.56")).toBe(1234.56);
  });

  it("negativos passam", () => {
    expect(lerNumeroPtBr("-1.234,56")).toBe(-1234.56);
    expect(lerNumeroPtBr("-0,5")).toBe(-0.5);
  });

  it("devolve null no que não é número", () => {
    expect(lerNumeroPtBr("")).toBeNull();
    expect(lerNumeroPtBr("   ")).toBeNull();
    expect(lerNumeroPtBr("abc")).toBeNull();
    expect(lerNumeroPtBr("-")).toBeNull();
    expect(lerNumeroPtBr(null)).toBeNull();
    expect(lerNumeroPtBr(undefined)).toBeNull();
  });

  it("número já numérico passa direto", () => {
    expect(lerNumeroPtBr(6)).toBe(6);
    expect(lerNumeroPtBr(NaN)).toBeNull();
  });

  // A decisão documentada: "1.234" sozinho vale 1,234 e não 1234. Quem quer mil
  // e duzentos digita "1234" ou "1.234,00"; tratar como milhar transformaria
  // "1.5" em 15, que é errado e silencioso.
  it("ponto sozinho é decimal, e isso é escolha, não descuido", () => {
    expect(lerNumeroPtBr("1.5")).toBe(1.5);
    expect(lerNumeroPtBr("1.234")).toBe(1.234);
    expect(lerNumeroPtBr("1.234,00")).toBe(1234);
  });

  // Com tolerância de 0,1 (a das atividades de finanças), as três grafias da
  // mesma resposta têm que cair dentro.
  it("as grafias da mesma resposta batem com o gabarito", () => {
    const gabarito = 6;
    for (const digitado of ["6", "6,00", "6.00", "R$ 6,00", "6,0"]) {
      const lido = lerNumeroPtBr(digitado)!;
      expect(Math.abs(lido - gabarito)).toBeLessThanOrEqual(0.1);
    }
  });
});

describe("formatarNumeroPtBr", () => {
  it("brl sempre com duas casas", () => {
    expect(formatarNumeroPtBr(6, "brl")).toBe("6,00");
    expect(formatarNumeroPtBr(1234.5, "brl")).toBe("1.234,50");
  });

  it("plain não inventa casas", () => {
    expect(formatarNumeroPtBr(6, "plain")).toBe("6");
    expect(formatarNumeroPtBr(6.5)).toBe("6,5");
  });

  it("percent tolera inteiro e quebrado", () => {
    expect(formatarNumeroPtBr(70, "percent")).toBe("70");
    expect(formatarNumeroPtBr(66.67, "percent")).toBe("66,67");
  });
});
