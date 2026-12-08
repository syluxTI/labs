import { describe, expect, it } from "vitest";
import {
  aplicarCamposDeTexto,
  extrairCamposDeTexto,
} from "../report-texto";

const REPORT = {
  capa: { empresa: "Tech", subtitulo: "Plano" },
  decisao: { justificativa: "Original.", riscos: ["Risco A", "Risco B"] },
  key_results: [
    { numero: 1, declaracao: "KR um", kpi: "Taxa de retrabalho", pilar: "operacao" },
  ],
};

describe("extrairCamposDeTexto", () => {
  it("acha todas as strings com path e rótulo humano, pulando chaves protegidas", () => {
    const campos = extrairCamposDeTexto(REPORT);
    const paths = campos.map((c) => c.path);
    expect(paths).toContain("capa.empresa");
    expect(paths).toContain("decisao.justificativa");
    expect(paths).toContain("decisao.riscos.0");
    expect(paths).toContain("key_results.0.declaracao");
    // protegidas: id/pilar/kpi não entram; números também não
    expect(paths).not.toContain("key_results.0.kpi");
    expect(paths).not.toContain("key_results.0.pilar");
    expect(paths).not.toContain("key_results.0.numero");
    const kr = campos.find((c) => c.path === "key_results.0.declaracao")!;
    expect(kr.label).toBe("Key results 1 · Declaracao");
  });
});

describe("aplicarCamposDeTexto", () => {
  it("aplica edições sem tocar estrutura, números ou campos protegidos", () => {
    const novo = aplicarCamposDeTexto(REPORT, {
      "decisao.justificativa": "Editada.",
      "decisao.riscos.1": "Risco B revisto",
      "key_results.0.declaracao": "KR um revisto",
    }) as typeof REPORT;
    expect(novo.decisao.justificativa).toBe("Editada.");
    expect(novo.decisao.riscos).toEqual(["Risco A", "Risco B revisto"]);
    expect(novo.key_results[0].declaracao).toBe("KR um revisto");
    expect(novo.key_results[0].numero).toBe(1);
    expect(novo.key_results[0].kpi).toBe("Taxa de retrabalho");
    // original intacto (imutável)
    expect(REPORT.decisao.justificativa).toBe("Original.");
  });

  it("ignora paths que não existem mais (report regenerado no meio)", () => {
    const novo = aplicarCamposDeTexto(REPORT, {
      "sumario.inexistente": "x",
      "decisao.riscos.9": "fora do array",
    }) as typeof REPORT;
    expect(novo).toEqual(REPORT);
  });
});
