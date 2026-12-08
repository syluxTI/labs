import { describe, expect, it } from "vitest";
import {
  mapReportToArvore,
  mapReportToDecisao,
  mapReportToDiagnostico,
  mapReportToHipoteses,
  unwrapReport,
} from "../ia-seed-mappers";

const DECK = {
  sumario: {
    quem_somos: { titulo: "Quem somos", texto: "Distribuidora familiar." },
    onde_estamos: { titulo: "Onde estamos", texto: "Operação travada." },
    onde_queremos_chegar: { titulo: "Onde queremos chegar", texto: "Escala." },
  },
  matriz_contradicoes: [{ pilar: "operacao", leitura_core: "Depende de pessoas." }],
  forca_por_pilar: [
    {
      pilar: "operacao",
      contradicao: { titulo: "Contradição", texto: "Diz que flui, trava." },
      sintomas: { titulo: "Sintomas", texto: "Retrabalho." },
      causa_raiz: { titulo: "Causa raiz", texto: "Sem processo." },
    },
  ],
  mapa_perdas: {
    perdas: [{ titulo: "Retrabalho", valor_brl: 12000, descricao: "Refação." }],
  },
  arvore_causa_raiz: {
    sintomas_visiveis: "Atrasos.",
    causas_imediatas: "Fluxo informal.",
    causas_subjacentes: "Sem dono do processo.",
    causa_raiz_fundamental: "AUSÊNCIA DE SISTEMA",
  },
};

describe("mapReportToDiagnostico", () => {
  it("mapeia o deck com nós da árvore", () => {
    const out = mapReportToDiagnostico(
      DECK,
      [
        {
          id: "ai-operacao",
          pilar: "operacao",
          sintoma_titulo: "Retrabalho",
          sintoma: "Pedidos voltam.",
          estrutura: "Fluxo sem etapas.",
          causa_raiz: "Nunca documentado.",
        },
      ],
      "operacao",
    );
    expect(out.executiveSummary).toContain("Quem somos: Distribuidora familiar.");
    expect(out.pilarAssessment.operacao).toContain("Leitura CORE: Depende de pessoas.");
    expect(out.losses[0]).toMatchObject({
      pilar: "operacao",
      monthly_loss_brl: "12000",
      monthly_loss_hours: "",
      frequency: "recorrente",
    });
    expect(out.problemTree[0]).toMatchObject({
      id: "seed-tree-ai-operacao",
      problem: "Retrabalho · Pedidos voltam.",
      why1: "Fluxo sem etapas.",
      root_cause: "Nunca documentado.",
    });
  });

  it("sem árvore, cai no arvore_causa_raiz do deck; malformado não explode", () => {
    const out = mapReportToDiagnostico(DECK, null, null);
    expect(out.problemTree[0].id).toBe("seed-tree-deck");
    expect(out.problemTree[0].pilar).toBe("receita");
    expect(out.problemTree[0].root_cause).toContain("AUSÊNCIA DE SISTEMA");

    const vazio = mapReportToDiagnostico({ sumario: "não é objeto" }, null, "x");
    expect(vazio.losses).toEqual([]);
    expect(vazio.problemTree).toEqual([]);
  });
});

describe("mapReportToArvore", () => {
  it("um nó por pilar; o principal ganha o arvore_causa_raiz", () => {
    const nodes = mapReportToArvore(
      {
        ...DECK,
        forca_por_pilar: [
          ...DECK.forca_por_pilar,
          {
            pilar: "gestao",
            contradicao: { titulo: "Contradição G", texto: "Mede sem usar." },
            sintomas: { titulo: "Sintomas G", texto: "Sem KPIs." },
            causa_raiz: { titulo: "Causa G", texto: "Sem rotina." },
          },
        ],
      },
      "operacao",
    );
    expect(nodes).toHaveLength(2);
    const principal = nodes.find((n) => n.pilar === "operacao")!;
    expect(principal.id).toBe("seed-arvore-operacao");
    expect(principal.sintoma).toBe("Retrabalho.");
    expect(principal.estrutura).toBe("Fluxo informal. Sem dono do processo.");
    expect(principal.causa_raiz_titulo).toBe("AUSÊNCIA DE SISTEMA");
    const gestao = nodes.find((n) => n.pilar === "gestao")!;
    expect(gestao.estrutura).toBe("Mede sem usar.");
    expect(gestao.causa_raiz_titulo).toBe("Causa G");
  });

  it("pilar inválido é descartado; report vazio → lista vazia", () => {
    expect(
      mapReportToArvore({ forca_por_pilar: [{ pilar: "marketing" }] }, null),
    ).toEqual([]);
    expect(mapReportToArvore(null, "operacao")).toEqual([]);
  });
});

describe("mapReportToDecisao", () => {
  it("mapeia decisão completa e tolera malformado", () => {
    const out = mapReportToDecisao({
      contexto: "Contexto.",
      decisao: {
        pilar_principal: "operacao",
        pilar_secundario: "marketing",
        justificativa: "Gargalo.",
        riscos: ["A", "B"],
        proximos_30_dias: ["X"],
      },
    });
    expect(out.pilar_principal).toBe("operacao");
    expect(out.pilar_secundario).toBeNull(); // "marketing" fora do conjunto
    expect(out.justificativa).toBe("Contexto.\n\nGargalo.");
    expect(out.riscos).toBe("- A\n- B");
    expect(out.proximos_passos).toBe("- X");

    expect(mapReportToDecisao(null).justificativa).toBe("");
  });
});

describe("mapReportToHipoteses", () => {
  it("distribui os agregados somando exatamente o score da IA", () => {
    const [h] = mapReportToHipoteses({
      hipoteses_priorizadas: [
        {
          ranking: 1,
          pilar: "operacao",
          titulo: "Operação sem processos",
          comentario_consultor: "Zero POPs documentados.",
          impact_score: 14,
          viability_score: 8,
        },
      ],
    });
    expect(h.id).toBe("seed-hipotese-0");
    expect(h.pilar).toBe("operacao");
    expect(h.descricao).toBe("Zero POPs documentados.");
    const impacto =
      h.impactoReceita + h.impactoEntrega + h.dependenciaDono + h.efeitoDomino;
    expect(impacto).toBe(14);
    expect(h.impactoReceita).toBeGreaterThanOrEqual(h.efeitoDomino); // resto nos primeiros
    const viab = h.clarezaProblema + h.acessoDados + h.capacidadeExecucao;
    expect(viab).toBe(8);
    for (const n of [h.impactoReceita, h.impactoEntrega, h.dependenciaDono, h.efeitoDomino]) {
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(5);
    }
    for (const n of [h.clarezaProblema, h.acessoDados, h.capacidadeExecucao]) {
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(3);
    }
  });

  it("clampa scores fora do intervalo e descarta itens sem pilar/título", () => {
    const rows = mapReportToHipoteses({
      hipoteses_priorizadas: [
        { pilar: "gestao", titulo: "Extremo", impact_score: 99, viability_score: 0 },
        { pilar: "marketing", titulo: "Fora do conjunto" },
        { pilar: "receita", titulo: "" },
      ],
    });
    expect(rows).toHaveLength(1);
    const h = rows[0];
    expect(
      h.impactoReceita + h.impactoEntrega + h.dependenciaDono + h.efeitoDomino,
    ).toBe(20); // clamp no teto
    expect(h.clarezaProblema + h.acessoDados + h.capacidadeExecucao).toBe(3); // clamp no piso
    expect(mapReportToHipoteses(null)).toEqual([]);
  });
});

describe("unwrapReport", () => {
  it("extrai report do wrapper e devolve cru quando não há wrapper", () => {
    expect(unwrapReport({ version: 1, report: { a: 1 } })).toEqual({ a: 1 });
    expect(unwrapReport({ contexto: "x" })).toEqual({ contexto: "x" });
    expect(unwrapReport(null)).toBeNull();
  });
});
