import { describe, it, expect } from "vitest";
import { rotuloDoBloco } from "../rotulo-do-bloco";

describe("rotuloDoBloco", () => {
  it("renomeia os dois blocos que conflitavam com o nome da especialidade", () => {
    expect(rotuloDoBloco("Processos")).toBe("Planejamento Estratégico");
    expect(rotuloDoBloco("Vendas")).toBe("Comercial");
  });

  it("normaliza acento, caixa e o prefixo [demo] do seed", () => {
    expect(rotuloDoBloco("PROCESSOS")).toBe("Planejamento Estratégico");
    expect(rotuloDoBloco("  vendas  ")).toBe("Comercial");
    expect(rotuloDoBloco("[demo] Processos")).toBe("Planejamento Estratégico");
  });

  /* Casamento exato: renomear um bloco que só MENCIONA a palavra faria o card
     anunciar uma etapa diferente da que o aluno está respondendo. */
  it("não toca em títulos que apenas contêm a palavra", () => {
    expect(rotuloDoBloco("Processos de Vendas")).toBe("Processos de Vendas");
    expect(rotuloDoBloco("Gestão de Vendas e Marketing")).toBe(
      "Gestão de Vendas e Marketing",
    );
  });

  it("devolve o título intacto quando não conhece o bloco", () => {
    expect(rotuloDoBloco("Financeiro")).toBe("Financeiro");
    expect(rotuloDoBloco("Gestão de Caixa e Precificação")).toBe(
      "Gestão de Caixa e Precificação",
    );
  });

  /* O card sempre mostra alguma coisa: título ausente vira string vazia, não
     "undefined" escrito na tela. */
  it("aceita ausência sem quebrar o card", () => {
    expect(rotuloDoBloco(null)).toBe("");
    expect(rotuloDoBloco(undefined)).toBe("");
    expect(rotuloDoBloco("")).toBe("");
  });
});
