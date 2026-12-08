import { describe, it, expect } from "vitest";
import {
  isJustificativaDesatualizada,
  parseMatrizJustificativa,
  type MatrizJustificativa,
} from "@/lib/core/matriz-justificativa";

const validContent = {
  version: 1,
  generated_at: "2026-07-28T12:00:00.000Z",
  model: "claude-sonnet-4-6",
  matriz_computed_at: "2026-07-20T10:00:00.000Z",
  pilares: [
    {
      pilar: "operacao",
      papel: "principal",
      titulo: "Por que Operação é o pilar principal",
      texto: "Maior nota em cap. de entrega (5/5).",
      candidato_proximo_ciclo: false,
    },
  ],
  sintese: {
    dados_revelam: "Opera no limite do dono.",
    core_vai_atacar: "Operação e Gestão.",
    muda_como_consequencia: "Pessoas ganha clareza.",
  },
};

describe("parseMatrizJustificativa", () => {
  it("maps a well-formed artifact content", () => {
    const parsed = parseMatrizJustificativa(validContent);

    expect(parsed?.modelo).toBe("claude-sonnet-4-6");
    expect(parsed?.matrizComputedAt).toBe("2026-07-20T10:00:00.000Z");
    expect(parsed?.porPilar.operacao).toMatchObject({
      papel: "principal",
      texto: "Maior nota em cap. de entrega (5/5).",
      candidatoProximoCiclo: false,
    });
    expect(parsed?.sintese?.dadosRevelam).toBe("Opera no limite do dono.");
  });

  it("returns null for junk instead of leaking a broken shape to the UI", () => {
    expect(parseMatrizJustificativa(null)).toBeNull();
    expect(parseMatrizJustificativa("nope")).toBeNull();
    expect(parseMatrizJustificativa([])).toBeNull();
    expect(parseMatrizJustificativa({})).toBeNull();
    expect(parseMatrizJustificativa({ pilares: [], sintese: null })).toBeNull();
  });

  it("drops pilar entries that are unusable but keeps the good ones", () => {
    const parsed = parseMatrizJustificativa({
      ...validContent,
      pilares: [
        ...validContent.pilares,
        { pilar: "inexistente", texto: "x" }, // pilar desconhecido
        { pilar: "gestao", texto: "   " }, // texto vazio
      ],
    });

    expect(Object.keys(parsed!.porPilar)).toEqual(["operacao"]);
  });

  it("drops a partial síntese — one column is not a síntese", () => {
    const parsed = parseMatrizJustificativa({
      ...validContent,
      sintese: { dados_revelam: "só isso" },
    });

    expect(parsed?.sintese).toBeNull();
    // mas os pilares seguem válidos
    expect(parsed?.porPilar.operacao).toBeTruthy();
  });
});

describe("isJustificativaDesatualizada", () => {
  const j = (matrizComputedAt: string | null): MatrizJustificativa => ({
    geradoEm: null,
    modelo: null,
    matrizComputedAt,
    porPilar: {},
    sintese: null,
  });

  it("flags text written before the matriz was recomputed", () => {
    expect(
      isJustificativaDesatualizada(
        j("2026-07-20T10:00:00.000Z"),
        "2026-07-25T10:00:00.000Z",
      ),
    ).toBe(true);
  });

  it("does not flag when the text matches the current matriz", () => {
    expect(
      isJustificativaDesatualizada(
        j("2026-07-20T10:00:00.000Z"),
        "2026-07-20T10:00:00.000Z",
      ),
    ).toBe(false);
  });

  it("stays quiet when either timestamp is missing", () => {
    expect(isJustificativaDesatualizada(null, "2026-07-25T10:00:00.000Z")).toBe(
      false,
    );
    expect(isJustificativaDesatualizada(j(null), "2026-07-25T10:00:00.000Z")).toBe(
      false,
    );
    expect(isJustificativaDesatualizada(j("2026-07-20T10:00:00.000Z"), null)).toBe(
      false,
    );
  });
});
