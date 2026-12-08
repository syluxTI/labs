import { describe, it, expect } from "vitest";
import {
  calcularTempoTotal,
  contarPerguntas,
  diagnosticoCompliance,
  diagnosticoPessoas,
  diagnosticoFinanceiro,
  diagnosticoVendas,
  diagnosticoProcessos,
  diagnosticoMarketing,
  diagnosticosPorPilar,
  todosDiagnosticos,
  type TipoResposta,
  type Diagnostico,
} from "../diagnosticos";
import { diagnosticoVendasCompleto } from "../diagnostico-vendas";
import { diagnosticoProcessosCompleto } from "../diagnostico-processos";
import { diagnosticoMarketingCompleto } from "../diagnostico-marketing";

// Valid tipos from the TipoResposta union
const VALID_TIPOS: TipoResposta[] = [
  "escala", "escolha_unica", "escolha_multipla", "texto", "numero",
  "sim_nao", "tabela", "moeda", "percentual", "lista", "funnel",
  "jornada", "journey_stages", "ferramentas_area", "tools_by_area",
  "sim_nao_explicar", "yes_no_explain", "mapeamento_areas",
];

// ─── calcularTempoTotal ───────────────────────────────────────────

describe("calcularTempoTotal", () => {
  it("sums tempoEstimado across all blocos", () => {
    const result = calcularTempoTotal(diagnosticoCompliance);
    // compliance has 8 blocos each with tempoEstimado: 2 = 16
    expect(result).toBe(16);
  });

  it("defaults to 3 minutes when tempoEstimado is missing", () => {
    const fake: Diagnostico = {
      id: "test",
      titulo: "Test",
      descricao: "Test",
      instrucoes: "Test",
      cor: "from-red-500 to-red-600",
      blocos: [
        { id: "b1", titulo: "B1", perguntas: [] },
        { id: "b2", titulo: "B2", perguntas: [], tempoEstimado: 5 },
      ],
    };
    // b1: 3 (default) + b2: 5 = 8
    expect(calcularTempoTotal(fake)).toBe(8);
  });

  it("returns 0 for a diagnostic with no blocos", () => {
    const empty: Diagnostico = {
      id: "empty",
      titulo: "Empty",
      descricao: "",
      instrucoes: "",
      cor: "",
      blocos: [],
    };
    expect(calcularTempoTotal(empty)).toBe(0);
  });
});

// ─── contarPerguntas ──────────────────────────────────────────────

describe("contarPerguntas", () => {
  it("counts all perguntas across blocos", () => {
    // compliance has 8 blocos × 3 perguntas = 24
    expect(contarPerguntas(diagnosticoCompliance)).toBe(24);
  });

  it("returns 0 for a diagnostic with no blocos", () => {
    const empty: Diagnostico = {
      id: "empty",
      titulo: "Empty",
      descricao: "",
      instrucoes: "",
      cor: "",
      blocos: [],
    };
    expect(contarPerguntas(empty)).toBe(0);
  });

  it("returns correct count for Pessoas diagnostic", () => {
    const count = contarPerguntas(diagnosticoPessoas);
    expect(count).toBeGreaterThan(0);
    // Manually verify: perfil(6) + 1(5) + 2(5) + 3(5) + 4(4) + 5(4) + 6(5) + 7(5) + 8(5) + 9(4) + 10(5) = 53
    expect(count).toBe(53);
  });
});

// ─── diagnosticosPorPilar mapping ─────────────────────────────────

describe("diagnosticosPorPilar", () => {
  it("contains all expected pilar keys", () => {
    const keys = Object.keys(diagnosticosPorPilar);
    expect(keys).toContain("compliance");
    expect(keys).toContain("pessoas");
    expect(keys).toContain("financeiro");
    expect(keys).toContain("receita");
    expect(keys).toContain("vendas");
    expect(keys).toContain("processos");
    expect(keys).toContain("marketing");
  });

  it("maps receita and vendas to the same diagnostico", () => {
    expect(diagnosticosPorPilar["receita"]).toBe(diagnosticosPorPilar["vendas"]);
  });

  it("maps vendas to diagnosticoVendasCompleto", () => {
    expect(diagnosticosPorPilar["vendas"]).toBe(diagnosticoVendasCompleto);
  });

  it("maps processos to diagnosticoProcessosCompleto", () => {
    expect(diagnosticosPorPilar["processos"]).toBe(diagnosticoProcessosCompleto);
  });

  it("maps marketing to diagnosticoMarketingCompleto", () => {
    expect(diagnosticosPorPilar["marketing"]).toBe(diagnosticoMarketingCompleto);
  });
});

// ─── todosDiagnosticos ────────────────────────────────────────────

describe("todosDiagnosticos", () => {
  it("contains 6 diagnostics", () => {
    expect(todosDiagnosticos).toHaveLength(6);
  });

  it("contains all inline diagnostics", () => {
    expect(todosDiagnosticos).toContain(diagnosticoCompliance);
    expect(todosDiagnosticos).toContain(diagnosticoPessoas);
    expect(todosDiagnosticos).toContain(diagnosticoFinanceiro);
    expect(todosDiagnosticos).toContain(diagnosticoVendas);
    expect(todosDiagnosticos).toContain(diagnosticoProcessos);
    expect(todosDiagnosticos).toContain(diagnosticoMarketing);
  });

  it("has unique IDs across all diagnostics", () => {
    const ids = todosDiagnosticos.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// ─── Structural integrity per diagnostic ──────────────────────────

describe.each([
  ["Compliance", diagnosticoCompliance],
  ["Pessoas", diagnosticoPessoas],
  ["Financeiro", diagnosticoFinanceiro],
  ["Vendas (inline)", diagnosticoVendas],
  ["Processos (inline)", diagnosticoProcessos],
  ["Marketing (inline)", diagnosticoMarketing],
] as const)("%s diagnostic", (_name, diag) => {
  it("has required top-level fields", () => {
    expect(diag.id).toBeTruthy();
    expect(diag.titulo).toBeTruthy();
    expect(diag.descricao).toBeTruthy();
    expect(diag.instrucoes).toBeTruthy();
    expect(diag.cor).toBeTruthy();
    expect(diag.blocos.length).toBeGreaterThan(0);
  });

  it("has unique bloco IDs", () => {
    const ids = diag.blocos.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has unique pergunta IDs across all blocos", () => {
    const ids = diag.blocos.flatMap((b) => b.perguntas.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses valid TipoResposta values", () => {
    for (const bloco of diag.blocos) {
      for (const pergunta of bloco.perguntas) {
        expect(VALID_TIPOS).toContain(pergunta.tipo);
      }
    }
  });

  it("all perguntas have non-empty texto", () => {
    for (const bloco of diag.blocos) {
      for (const pergunta of bloco.perguntas) {
        expect(pergunta.texto.length).toBeGreaterThan(0);
      }
    }
  });
});

// ─── Material integrity ───────────────────────────────────────────

describe.each([
  ["Compliance", diagnosticoCompliance],
  ["Pessoas", diagnosticoPessoas],
  ["Financeiro", diagnosticoFinanceiro],
  ["Vendas (inline)", diagnosticoVendas],
] as const)("%s materiais", (_name, diag) => {
  it("has materiais array defined", () => {
    expect(diag.materiais).toBeDefined();
    expect(diag.materiais!.length).toBeGreaterThan(0);
  });

  it("has unique material IDs", () => {
    const ids = diag.materiais!.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("all materials have required fields", () => {
    for (const mat of diag.materiais!) {
      expect(mat.id).toBeTruthy();
      expect(mat.categoria).toBeTruthy();
      expect(mat.nome).toBeTruthy();
      expect(typeof mat.obrigatorio).toBe("boolean");
    }
  });
});
