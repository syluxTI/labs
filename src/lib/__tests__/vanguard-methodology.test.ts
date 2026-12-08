import { describe, it, expect } from "vitest";
import {
  getEstagioFromLikert,
  likertToPercentual,
  percentualToLikert,
  aplicarValidacaoPorEvidencia,
  calcularIndicePrioridade,
  analisarMaturidade,
  gerarAnaliseCasoReal,
} from "../vanguard-methodology";

// ─── getEstagioFromLikert ───────────────────────────────────────────

describe("getEstagioFromLikert", () => {
  it("returns sobrevivencia for 1.0", () => {
    expect(getEstagioFromLikert(1.0)).toBe("sobrevivencia");
  });

  it("returns sobrevivencia at upper boundary 2.0", () => {
    expect(getEstagioFromLikert(2.0)).toBe("sobrevivencia");
  });

  it("returns intuicao at 2.1", () => {
    expect(getEstagioFromLikert(2.1)).toBe("intuicao");
  });

  it("returns intuicao at upper boundary 3.0", () => {
    expect(getEstagioFromLikert(3.0)).toBe("intuicao");
  });

  it("returns estruturacao at 3.1", () => {
    expect(getEstagioFromLikert(3.1)).toBe("estruturacao");
  });

  it("returns estruturacao at upper boundary 4.0", () => {
    expect(getEstagioFromLikert(4.0)).toBe("estruturacao");
  });

  it("returns escala at 4.1", () => {
    expect(getEstagioFromLikert(4.1)).toBe("escala");
  });

  it("returns escala at max 5.0", () => {
    expect(getEstagioFromLikert(5.0)).toBe("escala");
  });

  it("returns sobrevivencia for 0 (below range)", () => {
    expect(getEstagioFromLikert(0)).toBe("sobrevivencia");
  });
});

// ─── likertToPercentual ─────────────────────────────────────────────

describe("likertToPercentual", () => {
  it("converts 1 to 0%", () => {
    expect(likertToPercentual(1)).toBe(0);
  });

  it("converts 3 to 50%", () => {
    expect(likertToPercentual(3)).toBe(50);
  });

  it("converts 5 to 100%", () => {
    expect(likertToPercentual(5)).toBe(100);
  });

  it("converts 2.5 to 38%", () => {
    expect(likertToPercentual(2.5)).toBe(38);
  });
});

// ─── percentualToLikert ─────────────────────────────────────────────

describe("percentualToLikert", () => {
  it("converts 0% to 1", () => {
    expect(percentualToLikert(0)).toBe(1);
  });

  it("converts 50% to 3", () => {
    expect(percentualToLikert(50)).toBe(3);
  });

  it("converts 100% to 5", () => {
    expect(percentualToLikert(100)).toBe(5);
  });

  it("round-trips with likertToPercentual for integer values", () => {
    for (const likert of [1, 2, 3, 4, 5]) {
      const pct = likertToPercentual(likert);
      expect(percentualToLikert(pct)).toBe(likert);
    }
  });
});

// ─── aplicarValidacaoPorEvidencia ───────────────────────────────────

describe("aplicarValidacaoPorEvidencia", () => {
  it("downgrades score >= 4 without evidence to 3", () => {
    expect(aplicarValidacaoPorEvidencia(4, false)).toBe(3);
    expect(aplicarValidacaoPorEvidencia(4.5, false)).toBe(3);
    expect(aplicarValidacaoPorEvidencia(5, false)).toBe(3);
  });

  it("keeps score >= 4 unchanged when evidence exists", () => {
    expect(aplicarValidacaoPorEvidencia(4, true)).toBe(4);
    expect(aplicarValidacaoPorEvidencia(5, true)).toBe(5);
  });

  it("keeps score < 4 unchanged regardless of evidence", () => {
    expect(aplicarValidacaoPorEvidencia(3, false)).toBe(3);
    expect(aplicarValidacaoPorEvidencia(2.5, true)).toBe(2.5);
    expect(aplicarValidacaoPorEvidencia(1, false)).toBe(1);
  });
});

// ─── calcularIndicePrioridade ───────────────────────────────────────

describe("calcularIndicePrioridade", () => {
  it("returns (5 - score) * impacto", () => {
    expect(calcularIndicePrioridade(1, 3)).toBe(12);
    expect(calcularIndicePrioridade(5, 1)).toBe(0);
    expect(calcularIndicePrioridade(3, 2)).toBe(4);
  });

  it("returns 0 when score is max", () => {
    expect(calcularIndicePrioridade(5, 3)).toBe(0);
  });

  it("returns max when score is min with high impact", () => {
    expect(calcularIndicePrioridade(1, 3)).toBe(12);
  });
});

// ─── analisarMaturidade ─────────────────────────────────────────────

describe("analisarMaturidade", () => {
  it("handles a single pilar", () => {
    const result = analisarMaturidade([
      {
        pilarId: "vendas",
        pilarNome: "Vendas",
        respostasLikert: [3, 3, 3],
        materiaisEnviados: 0,
        materiaisObrigatorios: 0,
      },
    ]);

    expect(result.maturidades).toHaveLength(1);
    expect(result.maturidades[0].mediaLikert).toBe(3);
    expect(result.maturidades[0].estagio).toBe("intuicao");
    expect(result.maturidades[0].scorePercentual).toBe(50);
    expect(result.maturidades[0].temEvidencia).toBe(true);
  });

  it("handles multiple pilars and computes scoreGeral as average", () => {
    const result = analisarMaturidade([
      {
        pilarId: "pessoas",
        pilarNome: "Pessoas",
        respostasLikert: [1, 1],
        materiaisEnviados: 0,
        materiaisObrigatorios: 0,
      },
      {
        pilarId: "vendas",
        pilarNome: "Vendas",
        respostasLikert: [5, 5],
        materiaisEnviados: 0,
        materiaisObrigatorios: 0,
      },
    ]);

    expect(result.maturidades).toHaveLength(2);
    // Pessoas: 0%, Vendas: 100% → bruto avg = 50
    expect(result.scoreGeralBruto).toBe(50);
  });

  it("defaults to score 1 when respostasLikert is empty", () => {
    const result = analisarMaturidade([
      {
        pilarId: "processos",
        pilarNome: "Processos",
        respostasLikert: [],
        materiaisEnviados: 0,
        materiaisObrigatorios: 0,
      },
    ]);

    expect(result.maturidades[0].mediaLikert).toBe(1);
    expect(result.maturidades[0].scorePercentual).toBe(0);
    expect(result.maturidades[0].estagio).toBe("sobrevivencia");
  });

  it("applies evidence validation to adjusted scores", () => {
    const result = analisarMaturidade([
      {
        pilarId: "financeiro",
        pilarNome: "Financeiro",
        respostasLikert: [4, 4, 4],
        materiaisEnviados: 0,
        materiaisObrigatorios: 5, // no evidence
      },
    ]);

    // Score 4 without evidence → adjusted to 3 → 50%
    expect(result.maturidades[0].temEvidencia).toBe(false);
    expect(result.maturidades[0].scoreAjustado).toBe(50);
    expect(result.maturidades[0].estagioAjustado).toBe("intuicao");
    // Original stays at 75%
    expect(result.maturidades[0].scorePercentual).toBe(75);
  });

  it("sorts paretoImpacto by indicePrioridade descending", () => {
    const result = analisarMaturidade([
      {
        pilarId: "financeiro",
        pilarNome: "Financeiro",
        respostasLikert: [5, 5],
        materiaisEnviados: 5,
        materiaisObrigatorios: 5,
      },
      {
        pilarId: "processos",
        pilarNome: "Processos",
        respostasLikert: [1, 1],
        materiaisEnviados: 0,
        materiaisObrigatorios: 0,
      },
    ]);

    // Processos (score 1, impacto 2) should have higher priority than financeiro (score 5, impacto 3)
    expect(result.paretoImpacto[0].pilarId).toBe("processos");
    expect(result.paretoImpacto[0].isGargaloPrincipal).toBe(true);
    expect(result.paretoImpacto[1].isGargaloPrincipal).toBe(false);
  });

  it("marks the first item in paretoImpacto as gargaloPrincipal", () => {
    const result = analisarMaturidade([
      {
        pilarId: "vendas",
        pilarNome: "Vendas",
        respostasLikert: [2, 2],
        materiaisEnviados: 0,
        materiaisObrigatorios: 0,
      },
    ]);

    expect(result.gargaloPrincipal.pilarId).toBe("vendas");
    expect(result.gargaloPrincipal.isGargaloPrincipal).toBe(true);
  });

  it("returns zero scores and undefined gargalo when given empty array", () => {
    const result = analisarMaturidade([]);

    expect(result.maturidades).toHaveLength(0);
    expect(result.paretoImpacto).toHaveLength(0);
    expect(result.scoreGeralBruto).toBe(0);
    expect(result.scoreGeralAjustado).toBe(0);
    expect(result.gargaloPrincipal).toBeUndefined();
    expect(result.estagioGeral).toBe("sobrevivencia");
  });

  it("uses default impacto 2 for unknown pilar IDs", () => {
    const result = analisarMaturidade([
      {
        pilarId: "unknown_pilar",
        pilarNome: "Unknown",
        respostasLikert: [3, 3],
        materiaisEnviados: 0,
        materiaisObrigatorios: 0,
      },
    ]);

    expect(result.paretoImpacto[0].impactoNegocio).toBe(2);
  });
});

// ─── gerarAnaliseCasoReal ───────────────────────────────────────────

describe("gerarAnaliseCasoReal", () => {
  it("returns a consistent analysis with 5 pilars", () => {
    const result = gerarAnaliseCasoReal();

    expect(result.maturidades).toHaveLength(5);
    expect(result.paretoImpacto).toHaveLength(5);
    expect(result.gargaloPrincipal).toBeDefined();
    expect(result.gargaloPrincipal.isGargaloPrincipal).toBe(true);
  });

  it("produces stable output across calls", () => {
    const a = gerarAnaliseCasoReal();
    const b = gerarAnaliseCasoReal();

    expect(a.scoreGeralBruto).toBe(b.scoreGeralBruto);
    expect(a.scoreGeralAjustado).toBe(b.scoreGeralAjustado);
    expect(a.estagioGeral).toBe(b.estagioGeral);
    expect(a.gargaloPrincipal.pilarId).toBe(b.gargaloPrincipal.pilarId);
  });

  it("identifies vendas as the main bottleneck", () => {
    const result = gerarAnaliseCasoReal();
    // Vendas has low scores (~2.4) with impacto 3 (alto), beating processos (impacto 2)
    expect(result.gargaloPrincipal.pilarId).toBe("vendas");
  });
});
