import { describe, expect, it } from "vitest";
import {
  RELATORIOS_DO_CLIENTE,
  relatoriosDoCliente,
  type ArtifactDeRelatorio,
} from "../relatorios-do-cliente";

const comReport = (
  over: Partial<ArtifactDeRelatorio> & { artifact_type: string },
): ArtifactDeRelatorio => ({
  id: `${over.artifact_type}-${over.pilar ?? "geral"}`,
  status: "draft",
  pilar: null,
  updated_at: "2026-10-01T12:00:00Z",
  content: { report: { capa: {} } },
  ...over,
});

const base = {
  artifacts: [] as ArtifactDeRelatorio[],
  pilares: [] as never[],
  priorizacaoPublicada: false,
  arquiteturaPublicada: false,
};

describe("relatoriosDoCliente — a lista fixa dos entregáveis", () => {
  it("lista os seis relatórios mesmo com o ciclo vazio, todos indisponíveis", () => {
    const linhas = relatoriosDoCliente(base);
    expect(linhas).toHaveLength(RELATORIOS_DO_CLIENTE.length);
    expect(linhas.every((l) => l.disponivel === null)).toBe(true);
    expect(linhas.map((l) => l.titulo)).toEqual([
      "Diagnóstico Estrutural — Relatório de Inteligência",
      "Mapa de Decisão — Relatório",
      "OKR",
      "Plano de 16 Semanas",
      "Relatório de Evolução Mensal",
      "Relatório Final CORE — Parecer Executivo",
    ]);
  });

  it("não inclui nada fora da lista (atas, matrizes, artefatos de trabalho)", () => {
    const linhas = relatoriosDoCliente({
      ...base,
      artifacts: [
        comReport({ artifact_type: "ata_quinzenal", status: "signed" }),
        comReport({ artifact_type: "matriz_priorizacao", status: "signed" }),
        comReport({ artifact_type: "blueprint_report", status: "signed" }),
      ],
    });
    expect(linhas).toHaveLength(RELATORIOS_DO_CLIENTE.length);
    expect(linhas.every((l) => l.disponivel === null)).toBe(true);
  });

  it("o Diagnóstico só libera depois de aprovado", () => {
    const rascunho = relatoriosDoCliente({
      ...base,
      artifacts: [comReport({ artifact_type: "diagnostico_estrutural_report" })],
    });
    expect(rascunho[0].disponivel).toBeNull();

    const aprovado = relatoriosDoCliente({
      ...base,
      artifacts: [
        comReport({
          artifact_type: "diagnostico_estrutural_report",
          status: "approved",
        }),
      ],
    });
    expect(aprovado[0].disponivel).not.toBeNull();
    expect(aprovado[0].disponivel?.report).toEqual({ capa: {} });
  });

  it("o Mapa de Decisão depende da publicação da Priorização, não do status", () => {
    const artifacts = [comReport({ artifact_type: "mapa_decisao_report" })];
    const semPublicar = relatoriosDoCliente({ ...base, artifacts });
    expect(semPublicar[1].disponivel).toBeNull();

    const publicado = relatoriosDoCliente({
      ...base,
      artifacts,
      priorizacaoPublicada: true,
    });
    expect(publicado[1].disponivel).not.toBeNull();
  });

  it("OKR e Plano saem um por pilar do ciclo, e só com a Arquitetura publicada", () => {
    const linhas = relatoriosDoCliente({
      ...base,
      pilares: ["pessoas", "receita"] as never,
      arquiteturaPublicada: true,
      artifacts: [
        comReport({ artifact_type: "okr_report", pilar: "pessoas" }),
        comReport({ artifact_type: "plano_16_semanas_report", pilar: "receita" }),
      ],
    });

    const okr = linhas.filter((l) => l.tipo === "okr_report");
    const plano = linhas.filter((l) => l.tipo === "plano_16_semanas_report");
    expect(okr.map((l) => l.titulo)).toEqual(["OKR — Pessoas", "OKR — Receita"]);
    // Cada linha casa com o artifact DO SEU pilar — nada de um pilar baixar o
    // relatório do outro.
    expect(okr[0].disponivel).not.toBeNull();
    expect(okr[1].disponivel).toBeNull();
    expect(plano[0].disponivel).toBeNull();
    expect(plano[1].disponivel).not.toBeNull();
  });

  it("sem pilares definidos, OKR e Plano rendem uma linha só", () => {
    const linhas = relatoriosDoCliente(base);
    expect(linhas.filter((l) => l.tipo === "okr_report")).toHaveLength(1);
    expect(linhas.filter((l) => l.pilar !== null)).toHaveLength(0);
  });

  it("artifact sem `report` no content não vira download", () => {
    const linhas = relatoriosDoCliente({
      ...base,
      artifacts: [
        comReport({
          artifact_type: "relatorio_final_report",
          status: "signed",
          content: {},
        }),
      ],
    });
    expect(linhas.at(-1)?.disponivel).toBeNull();
  });

  it("entre dois assinados, fica o mais recente", () => {
    const linhas = relatoriosDoCliente({
      ...base,
      artifacts: [
        comReport({
          id: "antigo",
          artifact_type: "relatorio_evolucao_report",
          status: "signed",
          updated_at: "2026-09-01T12:00:00Z",
        }),
        comReport({
          id: "novo",
          artifact_type: "relatorio_evolucao_report",
          status: "signed",
          updated_at: "2026-10-01T12:00:00Z",
        }),
      ],
    });
    const evolucao = linhas.find((l) => l.tipo === "relatorio_evolucao_report");
    expect(evolucao?.disponivel?.artifactId).toBe("novo");
  });
});
