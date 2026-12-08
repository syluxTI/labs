import { describe, expect, it } from "vitest";
import { FASES_ORDEM } from "@/lib/core-methodology";
import {
  FASE_ROUTES,
  TOTAL_FASES,
  estadosDasFases,
  faseNumero,
  journeyFraction,
} from "@/lib/core/journey";

describe("jornada de 6 fases", () => {
  it("o Controle não é fase própria: a Consolidação é a fase 6", () => {
    expect(TOTAL_FASES).toBe(6);
    expect(FASES_ORDEM).not.toContain("controle");
    expect(faseNumero("execucao_guiada")).toBe(5);
    expect(faseNumero("consolidacao")).toBe(6);
  });

  it("a Execução Guiada segue com rota própria; o Controle vira sub-rota dela", () => {
    expect(FASE_ROUTES.execucao_guiada).toBe("/execucao");
    expect(Object.keys(FASE_ROUTES)).not.toContain("controle");
  });
});

describe("estadosDasFases", () => {
  it("na Execução Guiada (fase 5) a Consolidação continua trancada", () => {
    expect(estadosDasFases("execucao_guiada")).toEqual({
      imersao: "completed",
      diagnostico: "completed",
      priorizacao: "completed",
      arquitetura: "completed",
      execucao_guiada: "active",
      consolidacao: "locked",
    });
  });

  it("antes da Execução ela continua trancada", () => {
    const s = estadosDasFases("arquitetura");
    expect(s.arquitetura).toBe("active");
    expect(s.execucao_guiada).toBe("locked");
  });

  it("na Consolidação, a Execução fica concluída", () => {
    const s = estadosDasFases("consolidacao");
    expect(s.execucao_guiada).toBe("completed");
    expect(s.consolidacao).toBe("active");
  });

  it("sem fase atual (ou desconhecida) tudo fica trancado", () => {
    expect(Object.values(estadosDasFases(null)).every((s) => s === "locked")).toBe(true);
    expect(
      Object.values(estadosDasFases("fase_inexistente" as never)).every((s) => s === "locked"),
    ).toBe(true);
  });
});

describe("journeyFraction", () => {
  it("concluídas contam inteiras e a ativa conta metade, sobre 6 fases", () => {
    // 4 concluídas + metade da ativa (Execução) = 4,5 de 6.
    expect(journeyFraction(estadosDasFases("execucao_guiada"))).toBeCloseTo(4.5 / 6);
  });
});
