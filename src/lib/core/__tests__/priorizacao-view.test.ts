import { describe, it, expect } from "vitest";
import {
  impactoChip,
  resolvePriorizacaoView,
  toParagrafos,
  type ArvoreContent,
  type MapaDecisaoContent,
  type PriorizacaoCycleInput,
  type ResolvePriorizacaoInput,
} from "@/lib/core/priorizacao-view";
import { PRIORIZACAO_MOCK } from "@/data/core/priorizacao-mock";
import type {
  MatrizDecisaoRow,
  SubcriterioScoreRow,
} from "@/hooks/core/useMatrizDecisao";
import type { MapaDecisaoReport } from "@/types/core/ai-reports";
import type { MatrizJustificativa } from "@/lib/core/matriz-justificativa";

// ── Fixtures ──────────────────────────────────────────────────────────

const cycle = (over: Partial<PriorizacaoCycleInput> = {}): PriorizacaoCycleInput => ({
  cycle_number: 1,
  pilar_principal: null,
  pilar_secundario: null,
  ...over,
});

const matriz = (over: Partial<MatrizDecisaoRow> = {}): MatrizDecisaoRow =>
  ({
    cycle_id: "c1",
    pilar_scores: {},
    indice_core: 2.4,
    indice_classificacao: "instavel",
    financeiro_score: 2,
    filtro_financeiro_by_pilar: {
      gestao: true,
      pessoas: true,
      operacao: true,
      receita: true,
    },
    impacto_by_pilar: {
      operacao: { total: 17, components: {} },
      gestao: { total: 15, components: {} },
      pessoas: { total: 11, components: {} },
      receita: { total: 9, components: {} },
    },
    viabilidade: {
      total: 16,
      classification: "viavel",
      components: {
        clareza: 3,
        acesso: 4,
        decisao: 3,
        execucao: 3,
        aderencia: 3,
      },
    },
    sustentacao: {
      total: 46,
      classification: "funcional",
      centralizacao: 19,
      responsabilidade: 15,
      capacidade_crescimento: 12,
    },
    travado: false,
    corte: "2pilares-4krs",
    pilar_principal: "operacao",
    pilar_secundario: "gestao",
    desempate_por_efeito_dominio: false,
    warnings: [],
    computed_at: "2026-07-20T10:00:00.000Z",
    computed_by_model: "claude-opus-5",
    ...over,
  }) as MatrizDecisaoRow;

const score = (
  confidence: SubcriterioScoreRow["confidence"],
): SubcriterioScoreRow =>
  ({
    id: crypto.randomUUID(),
    cycle_id: "c1",
    pilar: "operacao",
    subcriterio: "padronizacao",
    respondent_kind: "dono",
    respondent_id: null,
    nota: 3,
    rationale: null,
    confidence,
    scored_at: "2026-07-20T10:00:00.000Z",
    scored_by_model: "claude-opus-5",
  }) as SubcriterioScoreRow;

const resolve = (over: Partial<ResolvePriorizacaoInput> = {}) =>
  resolvePriorizacaoView({
    cycle: cycle(),
    matriz: null,
    arvore: null,
    mapa: null,
    report: null,
    reportMeta: null,
    scores: [],
    allowMock: false,
    mock: PRIORIZACAO_MOCK,
    ...over,
  });

// ── Real pipeline data ────────────────────────────────────────────────

describe("resolvePriorizacaoView — pipeline data", () => {
  it("maps viabilidade and sustentação from the persisted matriz", () => {
    const vm = resolve({ matriz: matriz() });

    expect(vm.source).toBe("real");
    expect(vm.viabilidade?.headline).toMatchObject({
      total: 16,
      min: 5,
      max: 25,
      chipLabel: "Viável",
    });
    expect(vm.sustentacao?.headline).toMatchObject({
      total: 46,
      min: 15,
      max: 75,
      chipLabel: "Funcional",
    });
    expect(vm.sustentacao?.bars.map((b) => [b.label, b.value])).toEqual([
      ["Centralização", 19],
      ["Responsabilidade", 15],
      ["Cap. crescimento", 12],
    ]);
  });

  it("expands the five §A6 pills when components were persisted", () => {
    const vm = resolve({ matriz: matriz() });

    expect(vm.viabilidade?.pills?.map((p) => [p.label, p.value])).toEqual([
      ["Clareza", 3],
      ["Acesso", 4],
      ["Decisão", 3],
      ["Execução", 3],
      ["Aderência", 3],
    ]);
  });

  it("returns null pills on rows computed before components were persisted", () => {
    const vm = resolve({
      matriz: matriz({ viabilidade: { total: 16, classification: "viavel" } }),
    });

    // The headline still renders — only the breakdown is unavailable.
    expect(vm.viabilidade?.headline.total).toBe(16);
    expect(vm.viabilidade?.pills).toBeNull();
  });

  it("splits pillars into chosen and excluded", () => {
    const vm = resolve({
      cycle: cycle({ pilar_principal: "operacao", pilar_secundario: "gestao" }),
      matriz: matriz(),
    });

    expect(vm.pilares.principal).toMatchObject({
      pilar: "operacao",
      label: "Operação",
      impactoTotal: 17,
      impactoLabel: "Crítico",
      viabilidadeTotal: 16,
    });
    expect(vm.pilares.secundario).toMatchObject({
      pilar: "gestao",
      label: "Gestão",
      impactoTotal: 15,
      impactoLabel: "Alto",
    });
    expect(vm.pilares.excluidos.map((e) => e.pilar)).toEqual([
      "receita",
      "pessoas",
    ]);
  });
});

// ── Exclusion reasons come from real signals ──────────────────────────

describe("resolvePriorizacaoView — exclusion reasons", () => {
  it("cites the §A4 filtro financeiro when the pillar failed it", () => {
    const vm = resolve({
      cycle: cycle({ pilar_principal: "operacao" }),
      matriz: matriz({
        filtro_financeiro_by_pilar: {
          gestao: true,
          pessoas: false,
          operacao: true,
          receita: true,
        },
      }),
    });

    const pessoas = vm.pilares.excluidos.find((e) => e.pilar === "pessoas");
    expect(pessoas?.motivo).toContain("filtro financeiro");
  });

  it("compares impacto against the principal when the filtro passed", () => {
    const vm = resolve({
      cycle: cycle({ pilar_principal: "operacao" }),
      matriz: matriz(),
    });

    const receita = vm.pilares.excluidos.find((e) => e.pilar === "receita");
    expect(receita?.motivo).toContain("Impacto 9/20 contra 17/20");
    expect(receita?.motivo).toContain("Ciclo 2");
  });

  it("cites the corte rule when there is no impacto to compare", () => {
    const vm = resolve({
      cycle: cycle({ pilar_principal: "operacao" }),
      matriz: matriz({
        corte: "1pilar-3krs",
        // A 1-pilar corte leaves no secondary to promote.
        pilar_secundario: null,
        impacto_by_pilar: {
          gestao: null,
          pessoas: null,
          operacao: null,
          receita: null,
        },
      }),
    });

    const gestao = vm.pilares.excluidos.find((e) => e.pilar === "gestao");
    expect(gestao?.motivo).toContain("1 pilar");
  });

  it("counts the next cycle from cycle_number", () => {
    const vm = resolve({
      cycle: cycle({ cycle_number: 2, pilar_principal: "operacao" }),
      matriz: matriz(),
    });

    expect(vm.pilares.principal?.cicloLabel).toBe("Ciclo 2");
    expect(vm.pilares.excluidos[0].badgeLabel).toBe(
      "Excluído — Ciclo 2 · Revisão no Ciclo 3",
    );
  });
});

// ── Mock fallback ─────────────────────────────────────────────────────

describe("resolvePriorizacaoView — demo fallback", () => {
  it("falls back to the mock when there is no data and mock is allowed", () => {
    const vm = resolve({ allowMock: true });

    expect(vm).toBe(PRIORIZACAO_MOCK);
    expect(vm.source).toBe("mock");
  });

  it("never fabricates numbers when mock is not allowed", () => {
    const vm = resolve({ allowMock: false });

    expect(vm.source).toBe("real");
    expect(vm.viabilidade).toBeNull();
    expect(vm.sustentacao).toBeNull();
    expect(vm.narrativa).toBeNull();
    expect(vm.pilares.principal).toBeNull();
    expect(vm.arvore.nodes).toEqual([]);
  });

  it("prefers a real pillar decision over the mock, even with no matriz", () => {
    // A consultant can sign the Mapa de Decisão without the pipeline ever
    // running. Half-real pages are what make fabricated numbers invisible.
    const vm = resolve({
      cycle: cycle({ pilar_principal: "receita" }),
      allowMock: true,
    });

    expect(vm.source).toBe("real");
    expect(vm.pilares.principal?.pilar).toBe("receita");
    expect(vm.viabilidade).toBeNull();
  });
});

// ── Narrative precedence ──────────────────────────────────────────────

describe("resolvePriorizacaoView — narrative", () => {
  const report = (over: Partial<MapaDecisaoReport> = {}) =>
    ({
      capa: { empresa: "X", data: "20/07/2026", consultor: null, subtitulo: "" },
      contexto: "Contexto da decisão.",
      hipoteses_priorizadas: [],
      decisao: {
        pilar_principal: "operacao",
        pilar_secundario: "gestao",
        justificativa: "Primeiro parágrafo.\n\nSegundo parágrafo.",
        riscos: ["Risco A"],
        proximos_30_dias: ["Passo A"],
      },
      ownership: [],
      compromissos_das_partes: { core: [], cliente: [] },
      ...over,
    }) as MapaDecisaoReport;

  it("uses the AI report when present, contexto leading", () => {
    const vm = resolve({
      cycle: cycle({ pilar_principal: "operacao" }),
      report: report(),
      mapa: { pilar_principal: "operacao", pilar_secundario: null, justificativa: "Do consultor." },
    });

    expect(vm.narrativa?.paragrafos).toEqual([
      "Contexto da decisão.",
      "Primeiro parágrafo.",
      "Segundo parágrafo.",
    ]);
    expect(vm.narrativa?.riscos).toEqual(["Risco A"]);
    expect(vm.narrativa?.proximosPassos).toEqual(["Passo A"]);
  });

  it("falls back to the consultant's Mapa de Decisão", () => {
    const mapa: MapaDecisaoContent = {
      pilar_principal: "operacao",
      pilar_secundario: null,
      justificativa: "Só do consultor.",
      riscos: "- Risco 1\n- Risco 2",
      proximos_passos: "Passo 1\nPasso 2",
    };
    const vm = resolve({ cycle: cycle({ pilar_principal: "operacao" }), mapa });

    expect(vm.narrativa?.paragrafos).toEqual(["Só do consultor."]);
    expect(vm.narrativa?.riscos).toEqual(["Risco 1", "Risco 2"]);
    expect(vm.narrativa?.proximosPassos).toEqual(["Passo 1", "Passo 2"]);
  });

  it("is null when neither the AI nor the consultant wrote anything", () => {
    const vm = resolve({ cycle: cycle({ pilar_principal: "operacao" }) });
    expect(vm.narrativa).toBeNull();
  });
});

// ── Árvore de problema ────────────────────────────────────────────────

describe("resolvePriorizacaoView — árvore", () => {
  it("keeps only nodes with all three levels filled", () => {
    const arvore: ArvoreContent = {
      nodes: [
        {
          id: "a",
          pilar: "operacao",
          sintoma: "Entrega inconsistente",
          estrutura: "Sem processos",
          causa_raiz: "Sem indicadores",
        },
        {
          id: "b",
          pilar: "gestao",
          sintoma: "Só o sintoma",
          estrutura: "  ",
          causa_raiz: "",
        },
      ],
      notas: " nota ",
    };
    const vm = resolve({ cycle: cycle({ pilar_principal: "operacao" }), arvore });

    expect(vm.arvore.nodes).toHaveLength(1);
    expect(vm.arvore.nodes[0]).toMatchObject({
      id: "a",
      pilarLabel: "Operação",
      causaRaiz: { titulo: null, texto: "Sem indicadores" },
    });
    expect(vm.arvore.notas).toBe("nota");
  });

  it("carries the manchete when the node has one", () => {
    const arvore: ArvoreContent = {
      nodes: [
        {
          id: "ai-operacao",
          pilar: "operacao",
          sintoma_titulo: "Entrega inconsistente · Dependência do dono",
          sintoma: "Retrabalho ~40% · Prazo estourado ~38%",
          estrutura_titulo: "Sem processos · Sem papéis definidos",
          estrutura: "Operação por memória individual",
          causa_raiz_titulo: "Gestão sem indicadores",
          causa_raiz: "Sem KPI não há desvio",
        },
      ],
    };
    const vm = resolve({ cycle: cycle({ pilar_principal: "operacao" }), arvore });

    expect(vm.arvore.nodes[0].sintoma).toEqual({
      titulo: "Entrega inconsistente · Dependência do dono",
      texto: "Retrabalho ~40% · Prazo estourado ~38%",
    });
    expect(vm.arvore.nodes[0].estrutura.titulo).toBe(
      "Sem processos · Sem papéis definidos",
    );
    expect(vm.arvore.nodes[0].causaRaiz.titulo).toBe("Gestão sem indicadores");
  });

  it("treats a blank manchete as absent", () => {
    const arvore: ArvoreContent = {
      nodes: [
        {
          id: "a",
          pilar: "operacao",
          sintoma_titulo: "   ",
          sintoma: "Entrega inconsistente",
          estrutura: "Sem processos",
          causa_raiz: "Sem indicadores",
        },
      ],
    };
    const vm = resolve({ cycle: cycle({ pilar_principal: "operacao" }), arvore });

    expect(vm.arvore.nodes[0].sintoma.titulo).toBeNull();
  });
});

// ── Confidence signals ────────────────────────────────────────────────

describe("resolvePriorizacaoView — confidence", () => {
  it("surfaces warnings, corte and the computing model", () => {
    const vm = resolve({
      cycle: cycle({ pilar_principal: "operacao" }),
      matriz: matriz({ warnings: ["Receita pausada"], desempate_por_efeito_dominio: true }),
      reportMeta: { generated_at: "2026-07-21T09:00:00.000Z", model: "claude-opus-5" },
    });

    expect(vm.confianca.warnings).toEqual(["Receita pausada"]);
    expect(vm.confianca.corteLabel).toBe("2 pilares · 4 KRs");
    expect(vm.confianca.computedByModel).toBe("claude-opus-5");
    expect(vm.confianca.reportGeneratedAt).toBe("2026-07-21T09:00:00.000Z");
    expect(vm.confianca.desempatePorEfeitoDominio).toBe(true);
  });

  it("drops to baixa when the cycle is travado", () => {
    const vm = resolve({
      matriz: matriz({
        travado: true,
        pilar_principal: null,
        pilar_secundario: null,
      }),
    });

    expect(vm.confianca.travado).toBe(true);
    expect(vm.confianca.level).toBe("baixa");
    expect(vm.pilares.principal).toBeNull();
  });

  it("drops to baixa when warnings exist", () => {
    const vm = resolve({
      cycle: cycle({ pilar_principal: "operacao" }),
      matriz: matriz({ warnings: ["algo"] }),
      scores: [score("high"), score("high"), score("high")],
    });

    expect(vm.confianca.level).toBe("baixa");
  });

  it("reaches alta only with no warnings and mostly high-confidence scores", () => {
    const vm = resolve({
      cycle: cycle({ pilar_principal: "operacao" }),
      matriz: matriz(),
      scores: [score("high"), score("high"), score("high"), score("medium")],
    });

    expect(vm.confianca.subcriterios).toEqual({
      high: 3,
      medium: 1,
      low: 0,
      total: 4,
    });
    expect(vm.confianca.level).toBe("alta");
  });

  it("drops to baixa when more than a quarter of the scores are low-confidence", () => {
    const vm = resolve({
      cycle: cycle({ pilar_principal: "operacao" }),
      matriz: matriz(),
      scores: [score("low"), score("low"), score("high"), score("high")],
    });

    expect(vm.confianca.level).toBe("baixa");
  });
});

// ── Small pure helpers ────────────────────────────────────────────────

describe("impactoChip", () => {
  it.each([
    [20, "Crítico"],
    [17, "Crítico"],
    [16, "Alto"],
    [13, "Alto"],
    [12, "Moderado"],
    [8, "Moderado"],
    [7, "Baixo"],
    [0, "Baixo"],
  ])("%d → %s", (total, label) => {
    expect(impactoChip(total).label).toBe(label);
  });
});

describe("toParagrafos", () => {
  it("splits on blank lines and joins soft wraps", () => {
    expect(toParagrafos("Um\nsó\n\nDois")).toEqual(["Um só", "Dois"]);
  });

  it("returns nothing for empty input", () => {
    expect(toParagrafos(null)).toEqual([]);
    expect(toParagrafos("   ")).toEqual([]);
  });
});

// ── Justificativa da IA ───────────────────────────────────────────────

describe("resolvePriorizacaoView — justificativa da IA", () => {
  const justificativa = (
    over: Partial<MatrizJustificativa> = {},
  ): MatrizJustificativa => ({
    geradoEm: "2026-07-28T12:00:00.000Z",
    modelo: "claude-sonnet-4-6",
    matrizComputedAt: "2026-07-20T10:00:00.000Z",
    porPilar: {
      operacao: {
        pilar: "operacao",
        papel: "principal",
        titulo: "Por que Operação é o pilar principal",
        texto: "Maior nota em cap. de entrega (5/5) — não entrega sem o dono.",
        candidatoProximoCiclo: false,
      },
      pessoas: {
        pilar: "pessoas",
        papel: "excluido",
        titulo: "Por que Pessoas foi excluído do Ciclo 1",
        texto: "O problema de Pessoas é consequência de Operação desestruturada.",
        candidatoProximoCiclo: true,
      },
    },
    sintese: {
      dadosRevelam: "Opera no limite do dono.",
      coreVaiAtacar: "Operação e Gestão.",
      mudaComoConsequencia: "Pessoas ganha clareza como efeito.",
    },
    ...over,
  });

  it("uses the AI text as the motivo of a chosen pilar", () => {
    const vm = resolve({ matriz: matriz(), justificativa: justificativa() });

    expect(vm.pilares.principal?.motivo).toBe(
      "Maior nota em cap. de entrega (5/5) — não entrega sem o dono.",
    );
  });

  it("appends the next-cycle note to an excluded pilar flagged as candidate", () => {
    const vm = resolve({ matriz: matriz(), justificativa: justificativa() });
    const pessoas = vm.pilares.excluidos.find((e) => e.pilar === "pessoas");

    expect(pessoas?.motivo).toBe(
      "O problema de Pessoas é consequência de Operação desestruturada. Candidato ao Ciclo 2.",
    );
  });

  it("falls back to the deterministic template when the AI has nothing for that pilar", () => {
    // `receita` não está no porPilar do fixture — mantém o texto templatado.
    const vm = resolve({ matriz: matriz(), justificativa: justificativa() });
    const receita = vm.pilares.excluidos.find((e) => e.pilar === "receita");

    expect(receita?.motivo).toContain("Impacto 9/20 contra 17/20");
  });

  it("keeps every template intact when there is no AI analysis at all", () => {
    const semIA = resolve({ matriz: matriz() });
    const comIA = resolve({ matriz: matriz(), justificativa: justificativa() });

    // O pilar que a IA não cobriu lê igual nos dois casos — a ausência de
    // análise não pode mudar o que já era mostrado.
    const key = (vm: typeof semIA) =>
      vm.pilares.excluidos.find((e) => e.pilar === "receita")?.motivo;
    expect(key(semIA)).toBe(key(comIA));
    expect(semIA.pilares.principal?.motivo).not.toBe(
      comIA.pilares.principal?.motivo,
    );
  });

  it("marks a paused pilar with a paused badge instead of the exclusion one", () => {
    const vm = resolve({
      matriz: matriz(),
      justificativa: justificativa({
        porPilar: {
          receita: {
            pilar: "receita",
            papel: "pausado",
            titulo: "Por que Receita está pausado",
            texto: "Variação de receita é sintoma de entrega inconsistente.",
            candidatoProximoCiclo: true,
          },
        },
      }),
    });
    const receita = vm.pilares.excluidos.find((e) => e.pilar === "receita");

    expect(receita?.badgeLabel).toBe("Pausado — Ciclo 1");
  });

  it("carries the síntese onto the view model, and null when absent", () => {
    expect(
      resolve({ matriz: matriz(), justificativa: justificativa() }).sintese,
    ).toMatchObject({ dadosRevelam: "Opera no limite do dono." });
    expect(resolve({ matriz: matriz() }).sintese).toBeNull();
  });
});
