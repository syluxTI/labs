import { describe, it, expect } from "vitest";
import { normalizeInsight360Report } from "../devolutiva-normalize";
import { SAMPLE_DEVOLUTIVA } from "@/data/__tests__/fixtures/sample-devolutiva";

describe("normalizeInsight360Report", () => {
  it("preserva um relatório completo intacto (mesmo conteúdo)", () => {
    const normalized = normalizeInsight360Report(SAMPLE_DEVOLUTIVA.report);
    expect(normalized).toEqual(SAMPLE_DEVOLUTIVA.report);
  });

  it("preenche ranking_urgencia.ranking ausente com array vazio (bug do render)", () => {
    const broken = {
      ...SAMPLE_DEVOLUTIVA.report,
      ranking_urgencia: { titulo: "Ranking", descricao: "desc", insight_estrategico: "insight" },
    };
    const normalized = normalizeInsight360Report(broken);
    expect(normalized.ranking_urgencia.ranking).toEqual([]);
    expect(normalized.ranking_urgencia.titulo).toBe("Ranking");
  });

  it("preenche seções ausentes com objetos vazios estruturados", () => {
    const normalized = normalizeInsight360Report({});
    expect(normalized.capa).toEqual({});
    expect(normalized.resumo_executivo.pontos_chave).toEqual([]);
    expect(normalized.priorizacao_matematica.tabela).toEqual([]);
    expect(normalized.ranking_urgencia.ranking).toEqual([]);
    expect(normalized.visao_360.radar).toEqual([]);
    expect(normalized.visao_360.maior_gap).toEqual({});
    expect(normalized.analise_gap.tabela).toEqual([]);
    expect(normalized.pontos_criticos.pontos).toEqual([]);
    expect(normalized.contradicoes.internas).toEqual([]);
    expect(normalized.contradicoes.cruzadas).toEqual([]);
    expect(normalized.contradicoes.percepcao_inflada).toEqual([]);
    expect(normalized.diagnostico_completo.tabela).toEqual([]);
    expect(normalized.objetivos_anuais.key_results).toEqual([]);
    expect(normalized.objetivos_anuais.kpis).toEqual([]);
    expect(normalized.cronograma.fases).toEqual([]);
    expect(normalized.conclusao.diretrizes).toEqual([]);
  });

  it("tolera entradas não-objeto (null, undefined, string)", () => {
    for (const input of [null, undefined, "oops", 42, []]) {
      const normalized = normalizeInsight360Report(input);
      expect(normalized.ranking_urgencia.ranking).toEqual([]);
    }
  });

  it("remove itens null/undefined de arrays", () => {
    const broken = {
      ...SAMPLE_DEVOLUTIVA.report,
      ranking_urgencia: {
        ...SAMPLE_DEVOLUTIVA.report.ranking_urgencia,
        ranking: [{ area: "Financeiro", indice: 9 }, null, undefined],
      },
    };
    const normalized = normalizeInsight360Report(broken);
    expect(normalized.ranking_urgencia.ranking).toEqual([{ area: "Financeiro", indice: 9 }]);
  });

  it("substitui arrays que vieram como outro tipo", () => {
    const broken = {
      ...SAMPLE_DEVOLUTIVA.report,
      cronograma: { titulo: "Cronograma", fases: "não é um array" },
    };
    const normalized = normalizeInsight360Report(broken);
    expect(normalized.cronograma.fases).toEqual([]);
  });
});
