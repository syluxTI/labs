import { describe, it, expect } from "vitest";
import {
  adjustMaturityForEvidence,
  averageMaturity,
  calculateImpactScore,
  calculateRealPriority,
  calculateViabilityScore,
  canAdvanceToNextCiclo,
  CICLOS_MATURIDADE,
  CICLO_LABELS,
  decidePilares,
  evaluateHypothesis,
  FASES_ORDEM,
  FASE_LABELS,
  GATE_PROGRESSAO_EXECUCAO_PCT,
  GATE_PROGRESSAO_SCORE_MIN,
  getNextFase,
  getPreviousFase,
  IMPACT_SCORE_MAX,
  IMPACT_SCORE_MIN,
  MAX_PILARES_POR_CICLO,
  PILAR_LABELS,
  PILARES,
  PriorityHypothesis,
  REAL_PRIORITY_MAX,
  SECONDARY_THRESHOLD_PCT,
  suggestCicloMaturidade,
  TRILHAS_DECISAO,
  VIABILITY_SCORE_MAX,
  VIABILITY_SCORE_MIN,
} from "../core-methodology";

// ── Constants & labels ────────────────────────────────────────────────

describe("CORE constants & labels", () => {
  it("defines exactly 4 pilares canônicos", () => {
    expect(PILARES).toEqual(["gestao", "pessoas", "operacao", "receita"]);
    expect(PILARES.length).toBe(4);
  });

  it("has a label for every pilar", () => {
    for (const p of PILARES) {
      expect(PILAR_LABELS[p]).toBeDefined();
      expect(PILAR_LABELS[p].length).toBeGreaterThan(0);
    }
  });

  it("defines 3 ciclos de maturidade", () => {
    expect(CICLOS_MATURIDADE).toEqual([
      "organizacao_controle",
      "performance_eficiencia",
      "escala_sustentacao",
    ]);
  });

  it("has a label for every ciclo", () => {
    for (const c of CICLOS_MATURIDADE) {
      expect(CICLO_LABELS[c]).toBeDefined();
    }
  });

  it("defines 6 fases na ordem canônica (Controle é sub-fase da Execução)", () => {
    expect(FASES_ORDEM).toEqual([
      "imersao",
      "diagnostico",
      "priorizacao",
      "arquitetura",
      "execucao_guiada",
      "consolidacao",
    ]);
  });

  it("has a label for every fase", () => {
    for (const f of FASES_ORDEM) {
      expect(FASE_LABELS[f]).toBeDefined();
    }
  });

  it("enforces the max-2-pilares rule at the constant level", () => {
    expect(MAX_PILARES_POR_CICLO).toBe(2);
  });

  it("keeps secondary-pilar threshold between 50% and 70%", () => {
    expect(SECONDARY_THRESHOLD_PCT).toBeGreaterThanOrEqual(0.5);
    expect(SECONDARY_THRESHOLD_PCT).toBeLessThanOrEqual(0.7);
  });
});

// ── getNextFase ───────────────────────────────────────────────────────

describe("getNextFase", () => {
  it("retorna a próxima fase na ordem", () => {
    expect(getNextFase("imersao")).toBe("diagnostico");
    expect(getNextFase("diagnostico")).toBe("priorizacao");
    expect(getNextFase("priorizacao")).toBe("arquitetura");
    expect(getNextFase("arquitetura")).toBe("execucao_guiada");
    expect(getNextFase("execucao_guiada")).toBe("consolidacao");
  });

  it("retorna null na última fase", () => {
    expect(getNextFase("consolidacao")).toBeNull();
  });
});

// ── getPreviousFase ───────────────────────────────────────────────────

describe("getPreviousFase", () => {
  it("retorna a fase anterior na ordem", () => {
    expect(getPreviousFase("diagnostico")).toBe("imersao");
    expect(getPreviousFase("priorizacao")).toBe("diagnostico");
    expect(getPreviousFase("arquitetura")).toBe("priorizacao");
    expect(getPreviousFase("execucao_guiada")).toBe("arquitetura");
    expect(getPreviousFase("consolidacao")).toBe("execucao_guiada");
  });

  it("retorna null na primeira fase", () => {
    expect(getPreviousFase("imersao")).toBeNull();
  });
});

// ── adjustMaturityForEvidence ─────────────────────────────────────────

describe("adjustMaturityForEvidence", () => {
  it("mantém score <= 3 mesmo sem evidência", () => {
    expect(adjustMaturityForEvidence(1, false)).toBe(1);
    expect(adjustMaturityForEvidence(2, false)).toBe(2);
    expect(adjustMaturityForEvidence(3, false)).toBe(3);
  });

  it("rebaixa score 4 sem evidência para 3", () => {
    expect(adjustMaturityForEvidence(4, false)).toBe(3);
  });

  it("rebaixa score 5 sem evidência para 3", () => {
    expect(adjustMaturityForEvidence(5, false)).toBe(3);
  });

  it("preserva scores altos com evidência", () => {
    expect(adjustMaturityForEvidence(4, true)).toBe(4);
    expect(adjustMaturityForEvidence(5, true)).toBe(5);
  });
});

// ── averageMaturity ───────────────────────────────────────────────────

describe("averageMaturity", () => {
  it("retorna 0 para array vazio", () => {
    expect(averageMaturity([])).toBe(0);
  });

  it("calcula média simples quando todos têm evidência", () => {
    const result = averageMaturity([
      { pilar: "gestao", score: 2, hasEvidence: true },
      { pilar: "pessoas", score: 4, hasEvidence: true },
      { pilar: "operacao", score: 3, hasEvidence: true },
      { pilar: "receita", score: 5, hasEvidence: true },
    ]);
    expect(result).toBe(3.5);
  });

  it("aplica o rebaixamento por falta de evidência antes de promediar", () => {
    const result = averageMaturity([
      { pilar: "gestao", score: 5, hasEvidence: false }, // → 3
      { pilar: "pessoas", score: 5, hasEvidence: false }, // → 3
    ]);
    expect(result).toBe(3);
  });

  it("mistura evidência e não-evidência corretamente", () => {
    const result = averageMaturity([
      { pilar: "gestao", score: 5, hasEvidence: true }, // 5
      { pilar: "pessoas", score: 4, hasEvidence: false }, // 3
      { pilar: "operacao", score: 2, hasEvidence: false }, // 2
      { pilar: "receita", score: 1, hasEvidence: true }, // 1
    ]);
    expect(result).toBe((5 + 3 + 2 + 1) / 4);
  });
});

// ── suggestCicloMaturidade ────────────────────────────────────────────

describe("suggestCicloMaturidade", () => {
  it("sugere Organização/Controle para média abaixo de 3", () => {
    expect(suggestCicloMaturidade(1)).toBe("organizacao_controle");
    expect(suggestCicloMaturidade(2.9)).toBe("organizacao_controle");
  });

  it("sugere Performance/Eficiência para média entre 3 e 4", () => {
    expect(suggestCicloMaturidade(3)).toBe("performance_eficiencia");
    expect(suggestCicloMaturidade(3.99)).toBe("performance_eficiencia");
  });

  it("sugere Escala/Sustentação para média >= 4", () => {
    expect(suggestCicloMaturidade(4)).toBe("escala_sustentacao");
    expect(suggestCicloMaturidade(5)).toBe("escala_sustentacao");
  });
});

// ── Matriz de Priorização — cálculos isolados ─────────────────────────

describe("calculateImpactScore", () => {
  it("retorna o mínimo quando todos critérios = 1", () => {
    const score = calculateImpactScore({
      impactoReceita: 1,
      impactoEntrega: 1,
      dependenciaDono: 1,
      efeitoDomino: 1,
    });
    expect(score).toBe(IMPACT_SCORE_MIN);
    expect(score).toBe(4);
  });

  it("retorna o máximo quando todos critérios = 5", () => {
    const score = calculateImpactScore({
      impactoReceita: 5,
      impactoEntrega: 5,
      dependenciaDono: 5,
      efeitoDomino: 5,
    });
    expect(score).toBe(IMPACT_SCORE_MAX);
    expect(score).toBe(20);
  });

  it("soma os 4 critérios com peso igual", () => {
    const score = calculateImpactScore({
      impactoReceita: 5,
      impactoEntrega: 3,
      dependenciaDono: 2,
      efeitoDomino: 4,
    });
    expect(score).toBe(14);
  });
});

describe("calculateViabilityScore", () => {
  it("retorna o mínimo quando todos critérios = 1", () => {
    const score = calculateViabilityScore({
      clarezaProblema: 1,
      acessoDados: 1,
      capacidadeExecucao: 1,
    });
    expect(score).toBe(VIABILITY_SCORE_MIN);
    expect(score).toBe(3);
  });

  it("retorna o máximo quando todos critérios = 3", () => {
    const score = calculateViabilityScore({
      clarezaProblema: 3,
      acessoDados: 3,
      capacidadeExecucao: 3,
    });
    expect(score).toBe(VIABILITY_SCORE_MAX);
    expect(score).toBe(9);
  });
});

describe("calculateRealPriority", () => {
  it("multiplica impacto × viabilidade", () => {
    const result = calculateRealPriority(
      {
        impactoReceita: 5,
        impactoEntrega: 5,
        dependenciaDono: 5,
        efeitoDomino: 5,
      },
      {
        clarezaProblema: 3,
        acessoDados: 3,
        capacidadeExecucao: 3,
      },
    );
    expect(result).toBe(REAL_PRIORITY_MAX);
    expect(result).toBe(180);
  });

  it("respeita o piso 4 × 3 = 12", () => {
    const result = calculateRealPriority(
      {
        impactoReceita: 1,
        impactoEntrega: 1,
        dependenciaDono: 1,
        efeitoDomino: 1,
      },
      {
        clarezaProblema: 1,
        acessoDados: 1,
        capacidadeExecucao: 1,
      },
    );
    expect(result).toBe(12);
  });
});

describe("evaluateHypothesis", () => {
  it("combina impacto, viabilidade e prioridade numa estrutura única", () => {
    const result = evaluateHypothesis({
      pilar: "receita",
      titulo: "Conversão baixa no funil",
      impact: {
        impactoReceita: 5,
        impactoEntrega: 2,
        dependenciaDono: 3,
        efeitoDomino: 4,
      },
      viability: {
        clarezaProblema: 3,
        acessoDados: 2,
        capacidadeExecucao: 2,
      },
    });
    expect(result.pilar).toBe("receita");
    expect(result.titulo).toBe("Conversão baixa no funil");
    expect(result.impactScore).toBe(14);
    expect(result.viabilityScore).toBe(7);
    expect(result.realPriority).toBe(98);
  });
});

// ── decidePilares ─────────────────────────────────────────────────────

describe("decidePilares", () => {
  function makeHypothesis(
    pilar: PriorityHypothesis["pilar"],
    impactoReceita: 1 | 2 | 3 | 4 | 5,
    clarezaProblema: 1 | 2 | 3,
  ): PriorityHypothesis {
    return {
      pilar,
      titulo: `Hipótese de ${pilar}`,
      impact: {
        impactoReceita,
        impactoEntrega: 3,
        dependenciaDono: 3,
        efeitoDomino: 3,
      },
      viability: {
        clarezaProblema,
        acessoDados: 2,
        capacidadeExecucao: 2,
      },
    };
  }

  it("lança erro para lista vazia", () => {
    expect(() => decidePilares([])).toThrow();
  });

  it("devolve apenas primário quando há uma hipótese", () => {
    const result = decidePilares([makeHypothesis("receita", 5, 3)]);
    expect(result.primary.pilar).toBe("receita");
    expect(result.secondary).toBeNull();
    expect(result.descartados).toEqual([]);
  });

  it("elege secundário quando está acima do threshold de 60%", () => {
    // primário: impacto 14 × viab 7 = 98
    // secundário: impacto 14 × viab 7 = 98 (mesmo valor → acima de 60%)
    const result = decidePilares([
      makeHypothesis("receita", 5, 3),
      makeHypothesis("operacao", 5, 3),
    ]);
    expect(result.primary.pilar).toBeDefined();
    expect(result.secondary).not.toBeNull();
    expect(result.secondary?.realPriority).toBeGreaterThanOrEqual(
      result.primary.realPriority * SECONDARY_THRESHOLD_PCT,
    );
  });

  it("descarta secundário quando fica abaixo do threshold de 60%", () => {
    // primário muito forte, secundário muito fraco
    const result = decidePilares([
      makeHypothesis("receita", 5, 3), // 14 × 7 = 98
      makeHypothesis("pessoas", 1, 1), // 10 × 5 = 50 (50/98 = 51% < 60%)
    ]);
    expect(result.secondary).toBeNull();
    expect(result.descartados).toHaveLength(1);
    expect(result.descartados[0].pilar).toBe("pessoas");
  });

  it("escolhe o primário como o de maior PRIORIDADE_REAL", () => {
    const result = decidePilares([
      makeHypothesis("gestao", 2, 1),
      makeHypothesis("receita", 5, 3),
      makeHypothesis("operacao", 4, 2),
    ]);
    expect(result.primary.pilar).toBe("receita");
  });

  it("nunca seleciona mais que 2 pilares", () => {
    const result = decidePilares([
      makeHypothesis("gestao", 5, 3),
      makeHypothesis("pessoas", 5, 3),
      makeHypothesis("operacao", 5, 3),
      makeHypothesis("receita", 5, 3),
    ]);
    const selecionados = [result.primary, result.secondary].filter(
      (x) => x !== null,
    );
    expect(selecionados.length).toBeLessThanOrEqual(MAX_PILARES_POR_CICLO);
    expect(result.descartados.length).toBeGreaterThanOrEqual(2);
  });
});

// ── canAdvanceToNextCiclo ─────────────────────────────────────────────

describe("canAdvanceToNextCiclo", () => {
  it("avança quando score e execução atendem aos gates", () => {
    const result = canAdvanceToNextCiclo({
      pilarScore: GATE_PROGRESSAO_SCORE_MIN,
      executionRate: GATE_PROGRESSAO_EXECUCAO_PCT,
    });
    expect(result.readyToAdvance).toBe(true);
    expect(result.reasons).toEqual([]);
  });

  it("bloqueia avanço se score está abaixo do gate", () => {
    const result = canAdvanceToNextCiclo({
      pilarScore: 3,
      executionRate: 0.9,
    });
    expect(result.readyToAdvance).toBe(false);
    expect(result.reasons.some((r) => r.includes("Score"))).toBe(true);
  });

  it("bloqueia avanço se execução está abaixo do gate", () => {
    const result = canAdvanceToNextCiclo({
      pilarScore: 5,
      executionRate: 0.5,
    });
    expect(result.readyToAdvance).toBe(false);
    expect(result.reasons.some((r) => r.includes("execução"))).toBe(true);
  });

  it("acumula múltiplas razões de bloqueio", () => {
    const result = canAdvanceToNextCiclo({
      pilarScore: 2,
      executionRate: 0.3,
    });
    expect(result.readyToAdvance).toBe(false);
    expect(result.reasons.length).toBe(2);
  });
});

// ── Trilhas de decisão automática ────────────────────────────────────

describe("TRILHAS_DECISAO", () => {
  it("cobre os 4 sintomas dominantes mapeando para os 4 pilares", () => {
    const pilaresCobertos = new Set(
      Object.values(TRILHAS_DECISAO).map((t) => t.pilarEsperado),
    );
    expect(pilaresCobertos).toEqual(new Set(PILARES));
  });

  it("receita baixa aponta para o pilar receita", () => {
    expect(TRILHAS_DECISAO.receita_baixa_instavel.pilarEsperado).toBe("receita");
  });

  it("dependência do dono aponta para o pilar pessoas", () => {
    expect(TRILHAS_DECISAO.tudo_depende_do_dono.pilarEsperado).toBe("pessoas");
  });

  it("caos operacional aponta para o pilar gestao", () => {
    expect(TRILHAS_DECISAO.funciona_mas_caotico.pilarEsperado).toBe("gestao");
  });

  it("entrega ruim aponta para o pilar operacao", () => {
    expect(TRILHAS_DECISAO.vende_mas_nao_entrega.pilarEsperado).toBe("operacao");
  });

  it("cada trilha tem ao menos uma sub-frente", () => {
    for (const trilha of Object.values(TRILHAS_DECISAO)) {
      expect(trilha.subFrentes.length).toBeGreaterThan(0);
    }
  });
});
