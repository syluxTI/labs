import { describe, expect, it } from "vitest";
import { CORTE_MINIMO_PROVA, notaDeCorte, textoDoCorte } from "@/lib/academia/nota-de-corte";

describe("notaDeCorte", () => {
  it("prova sem corte cai no piso de 60, em vez de aprovar todo mundo", () => {
    // A regressão que motivou o piso: `passing_score` nulo faz o servidor
    // tratar a avaliação como participação — enviar aprova. Numa prova isso
    // liberava o módulo (ou a disciplina) seguinte com a folha em branco.
    expect(notaDeCorte({ kind: "prova", passing_score: null })).toBe(CORTE_MINIMO_PROVA);
  });

  it("prova cadastrada abaixo do piso ainda exige 60", () => {
    expect(notaDeCorte({ kind: "prova", passing_score: 40 })).toBe(60);
  });

  it("o piso não é teto: acima de 60 vale o que o admin pôs", () => {
    expect(notaDeCorte({ kind: "prova", passing_score: 80 })).toBe(80);
  });

  it("atividade e Perguntas seguem podendo valer participação", () => {
    expect(notaDeCorte({ kind: "atividade", passing_score: null })).toBeNull();
    expect(notaDeCorte({ kind: "exercicio", passing_score: 100 })).toBe(100);
  });

  it("textoDoCorte fala em mínimo, e some quando não há corte", () => {
    expect(textoDoCorte({ kind: "prova", passing_score: null })).toBe("mínimo 60%");
    expect(textoDoCorte({ kind: "atividade", passing_score: null })).toBeNull();
  });
});
