/**
 * Tests for `src/lib/core-matriz.ts` — the pure compute layer of the
 * CORE matriz de decisão. Anchored to the worked examples + thresholds
 * documented in `docs/core/calculo.md` (§A2-A9, §B1-B5).
 */
import { describe, it, expect } from "vitest";
import {
  aggregateSubcriterio,
  applyFiltroFinanceiro,
  classifyIndiceCore,
  computeImpacto,
  computeIndiceCore,
  computePilarScore,
  computeSustentacao,
  computeViabilidade,
  decideCorte,
  decideMatriz,
  INDICE_WARNING_PREFIX,
  isIndiceWarning,
  type DecideMatrizInput,
} from "@/lib/core-matriz";

describe("aggregateSubcriterio §B4 — documents outrank narrative", () => {
  it("with one document, narrative is ignored and confidence is high", () => {
    const r = aggregateSubcriterio({
      dono: 2,
      leaders: [3, 4],
      documents: [5],
    });
    expect(r.nota).toBe(5);
    expect(r.confidence).toBe("high");
    expect(r.reason).toMatch(/dado manda/);
  });

  it("with multiple documents disagreeing, takes the mean (§B4 doc precedence)", () => {
    const r = aggregateSubcriterio({
      dono: 5,
      leaders: [],
      documents: [2, 4],
    });
    expect(r.nota).toBe(3);
    expect(r.confidence).toBe("high");
    expect(r.reason).toMatch(/2 documentos/);
  });

  it("zero documents → falls back to dono+leader (existing logic untouched)", () => {
    const r = aggregateSubcriterio({
      dono: 3,
      leaders: [5],
      documents: [],
    });
    expect(r.nota).toBe(4);
  });
});

describe("aggregateSubcriterio §B5 — Financeiro needs documents", () => {
  it("pilar=financeiro + zero documents → confidence forced to low with §B5 reason", () => {
    const r = aggregateSubcriterio({
      dono: 4,
      leaders: [4, 5],
      documents: [],
      pilar: "financeiro",
    });
    expect(r.nota).not.toBeNull();
    expect(r.confidence).toBe("low");
    expect(r.reason).toMatch(/§B5/);
    expect(r.reason).toMatch(/DRE/);
  });

  it("pilar=financeiro WITH documents → high confidence, no §B5 flag", () => {
    const r = aggregateSubcriterio({
      dono: 4,
      leaders: [],
      documents: [3],
      pilar: "financeiro",
    });
    expect(r.confidence).toBe("high");
    expect(r.reason).not.toMatch(/§B5/);
  });

  it("non-financeiro pilar with zero documents → §B5 does NOT fire", () => {
    const r = aggregateSubcriterio({
      dono: 4,
      leaders: [5],
      documents: [],
      pilar: "gestao",
    });
    expect(r.confidence).toBe("high");
    expect(r.reason).not.toMatch(/§B5/);
  });
});

describe("aggregateSubcriterio (§B4 equal weight)", () => {
  it("returns null nota + low confidence when no sources answer", () => {
    expect(aggregateSubcriterio({ dono: null, leaders: [] })).toMatchObject({
      nota: null,
      confidence: "low",
    });
  });

  it("dono-only → medium confidence (§B5: sem líder → flag, não trava)", () => {
    const r = aggregateSubcriterio({ dono: 3, leaders: [] });
    expect(r.nota).toBe(3);
    expect(r.confidence).toBe("medium");
  });

  it("leader-only → low confidence", () => {
    const r = aggregateSubcriterio({ dono: null, leaders: [4] });
    expect(r.nota).toBe(4);
    expect(r.confidence).toBe("low");
  });

  it("dono + leader equal weight (3 + 5) / 2 = 4.0", () => {
    const r = aggregateSubcriterio({ dono: 3, leaders: [5] });
    expect(r.nota).toBe(4.0);
    expect(r.confidence).toBe("high");
  });

  it("rounds to 1 decimal", () => {
    const r = aggregateSubcriterio({ dono: 2, leaders: [3, 4] });
    // (2+3+4)/3 = 3.0 — easy case
    expect(r.nota).toBe(3.0);
  });
});

describe("computePilarScore (§A2 mean of 5)", () => {
  it("means the 5 subcritérios for Operação", () => {
    const score = computePilarScore(
      { padronizacao: 3, eficiencia: 4, qualidade: 2, capacidade: 5, gargalos: 1 },
      "operacao",
    );
    // (3+4+2+5+1)/5 = 3.0
    expect(score).toBe(3.0);
  });

  it("returns null if any required subcritério missing", () => {
    expect(
      computePilarScore({ padronizacao: 3, eficiencia: 4 }, "operacao"),
    ).toBeNull();
  });
});

describe("computeIndiceCore (§A3 + §B5 Receita paused)", () => {
  it("means 4 pilares when Receita active", () => {
    const idx = computeIndiceCore(
      { receita: 2.0, operacao: 3.0, pessoas: 4.0, gestao: 5.0 },
      { receitaPaused: false },
    );
    // (2+3+4+5)/4 = 3.5
    expect(idx).toBe(3.5);
  });

  it("means 3 pilares when Receita paused (§B5)", () => {
    const idx = computeIndiceCore(
      { operacao: 3.0, pessoas: 4.0, gestao: 5.0 },
      { receitaPaused: true },
    );
    // (3+4+5)/3 = 4.0
    expect(idx).toBe(4.0);
  });

  it("returns null when any required pilar missing", () => {
    expect(
      computeIndiceCore({ operacao: 3.0, pessoas: null, gestao: 5.0 }, { receitaPaused: true }),
    ).toBeNull();
  });

  // Regressão: ativar o agente de Receita (AGENT_STATUS.receita paused →
  // active, commit 4c5092b2) zerava o Índice de todo ciclo extraído ANTES da
  // ativação — eles não têm score de Receita nenhum. O Índice sumia e o
  // gerador do Diagnóstico Estrutural recusava o ciclo inteiro.
  it("drops an unscored pilar from the mean instead of nulling the index", () => {
    const idx = computeIndiceCore(
      { receita: null, operacao: 2.4, pessoas: 2.8, gestao: 2.3 },
      { receitaPaused: false },
    );
    // (2.4+2.8+2.3)/3 = 2.5 — o mesmo ÷3 que o ciclo tinha quando Receita
    // ainda estava pausado.
    expect(idx).toBe(2.5);
  });

  it("still returns null below the 3-pilar floor", () => {
    // Só Receita + Operação: média de 2 não é comparável entre ciclos.
    expect(
      computeIndiceCore(
        { receita: 1.8, operacao: 2.6, pessoas: null, gestao: null },
        { receitaPaused: false },
      ),
    ).toBeNull();
  });
});

describe("warning de composição do Índice", () => {
  const baseInput = (receitaPaused: boolean): DecideMatrizInput => ({
    receitaPaused,
    subcriterioNotas: {
      // Operação, Pessoas e Gestão pontuados; Receita sem nada.
      padronizacao: 2, eficiencia: 3, qualidade: 2, capacidade: 2, gargalos: 2,
      lideranca: 3, clareza: 3, cultura: 3, produtividade: 3, retencao: 2,
      kpis: 2, rotina: 2, decisao: 2, accountability: 3, estrategia: 2,
    } as DecideMatrizInput["subcriterioNotas"],
    pilarSignals: {},
  });

  it("avisa quais pilares ficaram de fora quando o Índice sai de 3", () => {
    const r = decideMatriz(baseInput(false));
    expect(r.indice_core).not.toBeNull();
    expect(r.warnings.some((w) => isIndiceWarning(w) && w.includes("Receita"))).toBe(true);
  });

  it("não avisa quando todos os pilares do Índice têm score", () => {
    const r = decideMatriz(baseInput(true));
    // Receita pausado já tem o próprio aviso; nenhum aviso de pilar sem score.
    expect(r.warnings.some((w) => w.startsWith(INDICE_WARNING_PREFIX))).toBe(false);
  });
});

describe("classifyIndiceCore (§A3 thresholds)", () => {
  it.each([
    [1.5, "travado"],
    [1.9, "travado"],
    [2.0, "instavel"],
    [2.9, "instavel"],
    [3.0, "estruturando"],
    [3.9, "estruturando"],
    [4.0, "escalavel"],
    [5.0, "escalavel"],
  ])("score %s → %s", (score, expected) => {
    expect(classifyIndiceCore(score)).toBe(expected);
  });
});

describe("applyFiltroFinanceiro (§A4 — ≥1 sim qualifies)", () => {
  it("zero sim → false", () => {
    expect(
      applyFiltroFinanceiro({ impacta_caixa: false, comprime_margem: false, libera_receita: false }),
    ).toBe(false);
  });

  it("any sim → true", () => {
    expect(
      applyFiltroFinanceiro({ impacta_caixa: true, comprime_margem: false, libera_receita: false }),
    ).toBe(true);
    expect(
      applyFiltroFinanceiro({ impacta_caixa: false, comprime_margem: true, libera_receita: false }),
    ).toBe(true);
    expect(
      applyFiltroFinanceiro({ impacta_caixa: false, comprime_margem: false, libera_receita: true }),
    ).toBe(true);
  });
});

describe("computeImpacto (§A5 — sum of 4 components, 4..20)", () => {
  it("returns sum", () => {
    expect(
      computeImpacto({
        impacto_receita: 5,
        impacto_entrega: 4,
        dependencia_dono: 5,
        efeito_dominio: 3,
      }),
    ).toBe(17);
  });

  it("returns null if any component missing", () => {
    expect(computeImpacto({ impacto_receita: 5, impacto_entrega: 4 })).toBeNull();
  });
});

describe("computeViabilidade (§A6 — sum 5..25)", () => {
  it.each([
    [{ clareza: 1, acesso: 1, decisao: 1, execucao: 1, aderencia: 1 }, 5, "bloqueada"],
    [{ clareza: 2, acesso: 2, decisao: 2, execucao: 2, aderencia: 2 }, 10, "baixa"],
    [{ clareza: 3, acesso: 3, decisao: 3, execucao: 3, aderencia: 3 }, 15, "viavel"],
    [{ clareza: 4, acesso: 4, decisao: 4, execucao: 4, aderencia: 4 }, 20, "alta"],
    [{ clareza: 5, acesso: 5, decisao: 5, execucao: 5, aderencia: 5 }, 25, "alta"],
  ] as const)("%j → total %d, %s", (input, total, klass) => {
    const r = computeViabilidade(input);
    expect(r.total).toBe(total);
    expect(r.classification).toBe(klass);
  });

  it("echoes the five notas back as components (so the UI can break the total down)", () => {
    const input = { clareza: 3, acesso: 4, decisao: 3, execucao: 3, aderencia: 2 };
    const r = computeViabilidade(input);
    expect(r.total).toBe(15);
    expect(r.components).toEqual(input);
  });

  it("copies components instead of aliasing the input", () => {
    const input = { clareza: 3, acesso: 4, decisao: 3, execucao: 3, aderencia: 3 };
    const r = computeViabilidade(input);
    input.clareza = 1;
    expect(r.components.clareza).toBe(3);
  });
});

describe("computeSustentacao (§A7 — 3 blocos × 5 critérios)", () => {
  it("totals across the three blocks", () => {
    const r = computeSustentacao({
      centralizacao: [3, 3, 3, 3, 3],
      responsabilidade: [4, 4, 4, 4, 4],
      capacidade_crescimento: [5, 5, 5, 5, 5],
    });
    expect(r.centralizacao).toBe(15);
    expect(r.responsabilidade).toBe(20);
    expect(r.capacidade_crescimento).toBe(25);
    expect(r.total).toBe(60);
    expect(r.classification).toBe("sustentavel");
  });

  it.each([
    [15, "critica"],
    [25, "critica"],
    [26, "fragil"],
    [40, "fragil"],
    [41, "funcional"],
    [55, "funcional"],
    [56, "sustentavel"],
    [75, "sustentavel"],
  ])("total %d → %s", (total, klass) => {
    // Spread the total over three blocks evenly enough for the test.
    const per = Math.floor(total / 3);
    const remainder = total - per * 3;
    const r = computeSustentacao({
      centralizacao: spread(per + remainder),
      responsabilidade: spread(per),
      capacidade_crescimento: spread(per),
    });
    expect(r.total).toBe(total);
    expect(r.classification).toBe(klass);
  });
});

function spread(sum: number): number[] {
  // 5 numbers 1..5 summing to `sum` (sum in 5..25).
  const arr = [1, 1, 1, 1, 1];
  let remaining = sum - 5;
  let i = 0;
  while (remaining > 0) {
    if (arr[i] < 5) {
      arr[i]++;
      remaining--;
    }
    i = (i + 1) % 5;
  }
  return arr;
}

describe("decideCorte (§A8)", () => {
  it("sustentação ≤ 25 → null (travado)", () => {
    expect(decideCorte(20, { donoOperador: false, liderancaReal: true })).toBeNull();
  });

  it("dono operador overrides everything else → 1 pilar", () => {
    expect(decideCorte(60, { donoOperador: true, liderancaReal: true })).toBe("1pilar-3krs");
  });

  it("sustentação < 40 → 1 pilar", () => {
    expect(decideCorte(30, { donoOperador: false, liderancaReal: false })).toBe("1pilar-3krs");
  });

  it("liderança real + ≥55 → 2 pilares 5 KRs", () => {
    expect(decideCorte(60, { donoOperador: false, liderancaReal: true })).toBe("2pilares-5krs");
  });

  it("default (≥40, sem liderança real) → 2 pilares 4 KRs", () => {
    expect(decideCorte(45, { donoOperador: false, liderancaReal: false })).toBe("2pilares-4krs");
  });
});

describe("decideMatriz — end-to-end happy path", () => {
  const baseSubcriterios = {
    // Operação — meio
    padronizacao: 3, eficiencia: 3, qualidade: 3, capacidade: 3, gargalos: 3,
    // Pessoas — bom
    lideranca: 4, clareza: 4, cultura: 4, produtividade: 4, retencao: 4,
    // Gestão — alto
    kpis: 5, rotina: 5, decisao: 5, accountability: 5, estrategia: 5,
    // Financeiro — médio
    margem: 3, caixa: 3, precificacao: 3, separacao: 3, leitura: 3,
  };

  it("Receita paused → indice = mean(3 pilares) and Receita não vira principal", () => {
    const r = decideMatriz({
      receitaPaused: true,
      subcriterioNotas: baseSubcriterios,
      pilarSignals: {
        operacao: {
          impacto_receita: 5, impacto_entrega: 5, dependencia_dono: 5, efeito_dominio: 5,
          filtro_financeiro: { impacta_caixa: true, comprime_margem: false, libera_receita: false },
        },
      },
      sustentacao: {
        centralizacao: [3, 3, 3, 3, 3],
        responsabilidade: [3, 3, 3, 3, 3],
        capacidade_crescimento: [3, 3, 3, 3, 3],
      },
    });

    // Pilar scores
    expect(r.pilar_scores.receita).toBeNull();
    expect(r.pilar_scores.operacao).toBe(3.0);
    expect(r.pilar_scores.pessoas).toBe(4.0);
    expect(r.pilar_scores.gestao).toBe(5.0);

    // Índice CORE = (3 + 4 + 5) / 3 = 4.0
    expect(r.indice_core).toBe(4.0);
    expect(r.indice_classificacao).toBe("escalavel");

    // Operação qualified by filtro and has max impacto → principal
    expect(r.pilar_principal).toBe("operacao");

    // Warning surfaces the paused state
    expect(r.warnings.some((w) => w.includes("Receita pausado"))).toBe(true);
  });

  it("Sustentação ≤ 25 → travado, no principal pilar", () => {
    const r = decideMatriz({
      receitaPaused: true,
      subcriterioNotas: baseSubcriterios,
      pilarSignals: {
        operacao: {
          impacto_receita: 5, impacto_entrega: 5, dependencia_dono: 5, efeito_dominio: 5,
          filtro_financeiro: { impacta_caixa: true, comprime_margem: false, libera_receita: false },
        },
      },
      sustentacao: {
        centralizacao: [1, 1, 1, 1, 1],
        responsabilidade: [1, 1, 1, 1, 1],
        capacidade_crescimento: [1, 1, 1, 1, 1],
      },
    });

    expect(r.travado).toBe(true);
    expect(r.pilar_principal).toBeNull();
    expect(r.pilar_secundario).toBeNull();
    expect(r.warnings.some((w) => w.includes("Sustentação ≤ 25"))).toBe(true);
  });

  it("empate por impacto → desempata por efeito_dominio (§A5)", () => {
    const r = decideMatriz({
      receitaPaused: true,
      subcriterioNotas: baseSubcriterios,
      pilarSignals: {
        // Total = 5+4+5+3 = 17 (efeito_dominio=3)
        operacao: {
          impacto_receita: 5, impacto_entrega: 4, dependencia_dono: 5, efeito_dominio: 3,
          filtro_financeiro: { impacta_caixa: true, comprime_margem: false, libera_receita: false },
        },
        // Total = 4+4+4+5 = 17 (efeito_dominio=5) — same total, higher domino
        pessoas: {
          impacto_receita: 4, impacto_entrega: 4, dependencia_dono: 4, efeito_dominio: 5,
          filtro_financeiro: { impacta_caixa: true, comprime_margem: false, libera_receita: false },
        },
      },
      sustentacao: {
        centralizacao: [3, 3, 3, 3, 3],
        responsabilidade: [3, 3, 3, 3, 3],
        capacidade_crescimento: [3, 3, 3, 3, 3],
      },
    });

    // Same total (17 each), Pessoas wins by efeito_dominio=5 > 3.
    expect(r.pilar_principal).toBe("pessoas");
    expect(r.pilar_secundario).toBe("operacao");
    expect(r.desempate_por_efeito_dominio).toBe(true);
  });
});
