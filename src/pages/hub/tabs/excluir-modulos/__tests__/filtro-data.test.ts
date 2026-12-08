// Regras do filtro por data de cadastro (aba Hub › Excluir módulos).
import { describe, expect, it } from "vitest";
import {
  FILTRO_QUALQUER,
  mesDe,
  passaNoFiltro,
  rotuloDeMes,
  rotuloDoFiltro,
} from "../filtro-data";

const diasAtras = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

describe("mesDe / rotuloDeMes", () => {
  it("devolve YYYY-MM e o rótulo curto em português", () => {
    expect(mesDe("2026-10-18T12:00:00Z")).toBe("2026-10");
    expect(rotuloDeMes("2026-10")).toBe("out/2026");
    expect(rotuloDeMes("2026-01")).toBe("jan/2026");
  });

  it("aguenta data ausente ou inválida", () => {
    expect(mesDe(null)).toBeNull();
    expect(mesDe(undefined)).toBeNull();
    expect(mesDe("nao é data")).toBeNull();
  });
});

describe("passaNoFiltro", () => {
  it('"qualquer data" aceita tudo, inclusive cliente sem data', () => {
    expect(passaNoFiltro(FILTRO_QUALQUER, diasAtras(500))).toBe(true);
    expect(passaNoFiltro(FILTRO_QUALQUER, null)).toBe(true);
  });

  it("faixa relativa corta pela janela de dias", () => {
    const filtro = { tipo: "dias", dias: 7 } as const;
    expect(passaNoFiltro(filtro, diasAtras(2))).toBe(true);
    expect(passaNoFiltro(filtro, diasAtras(6.9))).toBe(true);
    expect(passaNoFiltro(filtro, diasAtras(8))).toBe(false);
  });

  it("recorte por mês compara o mês do cadastro", () => {
    expect(passaNoFiltro({ tipo: "mes", mes: "2026-10" }, "2026-10-01T12:00:00Z")).toBe(true);
    expect(passaNoFiltro({ tipo: "mes", mes: "2026-10" }, "2026-09-30T12:00:00Z")).toBe(false);
  });

  it("cliente sem data sai de qualquer recorte com data", () => {
    // Não há como afirmar que ele pertence à faixa — melhor não oferecer uma
    // exclusão em cima de um palpite.
    expect(passaNoFiltro({ tipo: "dias", dias: 30 }, null)).toBe(false);
    expect(passaNoFiltro({ tipo: "mes", mes: "2026-10" }, undefined)).toBe(false);
  });
});

describe("rotuloDoFiltro", () => {
  it("descreve o recorte ativo", () => {
    expect(rotuloDoFiltro(FILTRO_QUALQUER)).toBe("Qualquer data");
    expect(rotuloDoFiltro({ tipo: "dias", dias: 30 })).toBe("Últimos 30 dias");
    expect(rotuloDoFiltro({ tipo: "mes", mes: "2026-02" })).toBe("fev/2026");
  });
});
