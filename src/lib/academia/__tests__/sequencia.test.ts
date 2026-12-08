import { describe, expect, it } from "vitest";
import { ehMarco, proximoMarco, semanaDe } from "@/lib/academia/sequencia";

describe("ehMarco", () => {
  it("os múltiplos de 5 são marcos", () => {
    expect([5, 10, 15, 100].map(ehMarco)).toEqual([true, true, true, true]);
  });

  it("o resto não é", () => {
    expect([1, 4, 6, 9, 11].map(ehMarco)).toEqual([false, false, false, false, false]);
  });

  // Zero é múltiplo de 5 em aritmética, e não é conquista nenhuma. Sem esta
  // guarda, o aluno que nunca entrou receberia o pop-up de comemoração.
  it("ZERO não é marco", () => {
    expect(ehMarco(0)).toBe(false);
  });
});

describe("proximoMarco", () => {
  it("antes do primeiro marco, o alvo é 5", () => {
    expect([0, 1, 4].map(proximoMarco)).toEqual([5, 5, 5]);
  });

  // ESTANDO EM 5, o próximo é 10 e não 5. Devolver o próprio número faria a
  // tela dizer "faltam 0 dias para 5 dias" — comemorando para sempre o que já
  // aconteceu.
  it("estando em um marco, aponta o seguinte", () => {
    expect(proximoMarco(5)).toBe(10);
    expect(proximoMarco(10)).toBe(15);
  });

  it("no meio do caminho", () => {
    expect([6, 9, 11].map(proximoMarco)).toEqual([10, 10, 15]);
  });

  it("número quebrado ou negativo não quebra a conta", () => {
    expect(proximoMarco(4.7)).toBe(5);
    expect(proximoMarco(-3)).toBe(5);
  });
});

describe("semanaDe", () => {
  it("devolve domingo a sábado, sete dias", () => {
    // 2026-08-26 é uma quarta-feira.
    expect(semanaDe("2026-08-26")).toEqual([
      "2026-08-23", "2026-08-24", "2026-08-25", "2026-08-26",
      "2026-08-27", "2026-08-28", "2026-08-29",
    ]);
  });

  it("o próprio domingo abre a semana dele", () => {
    expect(semanaDe("2026-08-23")[0]).toBe("2026-08-23");
  });

  it("o sábado fecha a semana dele", () => {
    const s = semanaDe("2026-08-29");
    expect(s[6]).toBe("2026-08-29");
    expect(s[0]).toBe("2026-08-23");
  });

  // A semana que cruza o mês é onde uma conta feita com números do dia
  // (dia - diaDaSemana) quebraria, devolvendo dia zero ou negativo.
  it("atravessa a virada do mês", () => {
    expect(semanaDe("2026-09-01")).toEqual([
      "2026-08-30", "2026-08-31", "2026-09-01",
      "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-05",
    ]);
  });

  it("atravessa a virada do ano", () => {
    const s = semanaDe("2027-01-01");
    expect(s[0]).toBe("2026-12-27");
    expect(s).toContain("2027-01-01");
    expect(s).toHaveLength(7);
  });

  it("29 de fevereiro de ano bissexto", () => {
    expect(semanaDe("2028-02-29")).toContain("2028-02-29");
    expect(semanaDe("2028-02-29")).toHaveLength(7);
  });

  it("data inválida devolve vazio em vez de sete NaN", () => {
    expect(semanaDe("nao-e-data")).toEqual([]);
  });

  it("sempre sete dias, sempre em ordem, para qualquer dia do ano", () => {
    for (let i = 0; i < 400; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      const s = semanaDe(d);
      expect(s).toHaveLength(7);
      expect(s).toContain(d);
      expect([...s].sort()).toEqual(s);
    }
  });
});
