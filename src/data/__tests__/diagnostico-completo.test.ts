import { describe, it, expect } from "vitest";
import { diagnosticoVendasCompleto } from "../diagnostico-vendas";
import { diagnosticoProcessosCompleto } from "../diagnostico-processos";
import { diagnosticoMarketingCompleto } from "../diagnostico-marketing";
import type { TipoResposta } from "../diagnosticos";

const VALID_TIPOS: TipoResposta[] = [
  "escala", "escolha_unica", "escolha_multipla", "texto", "numero",
  "sim_nao", "tabela", "moeda", "percentual", "lista", "funnel",
  "jornada", "journey_stages", "ferramentas_area", "tools_by_area",
  "sim_nao_explicar", "yes_no_explain", "mapeamento_areas",
];

// ─── Vendas Completo ──────────────────────────────────────────────

describe("diagnosticoVendasCompleto", () => {
  it("has id 'vendas'", () => {
    expect(diagnosticoVendasCompleto.id).toBe("vendas");
  });

  it("has 10 blocos", () => {
    expect(diagnosticoVendasCompleto.blocos).toHaveLength(10);
  });

  it("has unique bloco IDs", () => {
    const ids = diagnosticoVendasCompleto.blocos.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has unique pergunta IDs across all blocos", () => {
    const ids = diagnosticoVendasCompleto.blocos.flatMap((b) => b.perguntas.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses valid TipoResposta values", () => {
    for (const bloco of diagnosticoVendasCompleto.blocos) {
      for (const pergunta of bloco.perguntas) {
        expect(VALID_TIPOS).toContain(pergunta.tipo);
      }
    }
  });

  it("has materiais defined with unique IDs", () => {
    expect(diagnosticoVendasCompleto.materiais).toBeDefined();
    expect(diagnosticoVendasCompleto.materiais!.length).toBeGreaterThan(0);
    const ids = diagnosticoVendasCompleto.materiais!.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("includes mixed question types", () => {
    const tipos = new Set(
      diagnosticoVendasCompleto.blocos.flatMap((b) => b.perguntas.map((p) => p.tipo))
    );
    expect(tipos.has("escala")).toBe(true);
  });
});

// ─── Processos Completo ───────────────────────────────────────────

describe("diagnosticoProcessosCompleto", () => {
  it("has id 'processos'", () => {
    expect(diagnosticoProcessosCompleto.id).toBe("processos");
  });

  it("has 10 blocos", () => {
    expect(diagnosticoProcessosCompleto.blocos).toHaveLength(10);
  });

  it("has unique bloco IDs", () => {
    const ids = diagnosticoProcessosCompleto.blocos.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has unique pergunta IDs across all blocos", () => {
    const ids = diagnosticoProcessosCompleto.blocos.flatMap((b) => b.perguntas.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses valid TipoResposta values", () => {
    for (const bloco of diagnosticoProcessosCompleto.blocos) {
      for (const pergunta of bloco.perguntas) {
        expect(VALID_TIPOS).toContain(pergunta.tipo);
      }
    }
  });

  it("has materiaisApoio defined with unique IDs", () => {
    const materiais = diagnosticoProcessosCompleto.materiaisApoio || diagnosticoProcessosCompleto.materiais;
    expect(materiais).toBeDefined();
    expect(materiais!.length).toBeGreaterThan(0);
    const ids = materiais!.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// ─── Marketing Completo ───────────────────────────────────────────

describe("diagnosticoMarketingCompleto", () => {
  it("has id 'marketing'", () => {
    expect(diagnosticoMarketingCompleto.id).toBe("marketing");
  });

  it("has 10 blocos", () => {
    expect(diagnosticoMarketingCompleto.blocos).toHaveLength(10);
  });

  it("has unique bloco IDs", () => {
    const ids = diagnosticoMarketingCompleto.blocos.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has unique pergunta IDs across all blocos", () => {
    const ids = diagnosticoMarketingCompleto.blocos.flatMap((b) => b.perguntas.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses valid TipoResposta values", () => {
    for (const bloco of diagnosticoMarketingCompleto.blocos) {
      for (const pergunta of bloco.perguntas) {
        expect(VALID_TIPOS).toContain(pergunta.tipo);
      }
    }
  });

  it("has materiais defined with unique IDs", () => {
    const materiais = diagnosticoMarketingCompleto.materiaisApoio || diagnosticoMarketingCompleto.materiais;
    expect(materiais).toBeDefined();
    expect(materiais!.length).toBeGreaterThan(0);
    const ids = materiais!.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
