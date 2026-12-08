import { describe, expect, it } from "vitest";
import {
  computeConsultantAttention,
  DOC_PILAR_LABELS,
  DOC_PILARES,
  SLOT_PILAR,
  type ConsultantAttentionInput,
} from "../core-consultant-attention";
import { pilaresDeEspecialidades } from "../consultant-specialties";
import { ONBOARDING_DOCUMENT_SLOTS } from "@/data/core/onboarding-documents";

const base: ConsultantAttentionInput = {
  pilares: [],
  pilarPrincipal: null,
  pilarSecundario: null,
  pendingDocCountByPilar: {},
};

describe("DOC_PILARES", () => {
  it("covers the 4 maturity pilares plus financeiro, with labels", () => {
    expect(DOC_PILARES).toEqual([
      "gestao",
      "pessoas",
      "operacao",
      "receita",
      "financeiro",
    ]);
    for (const pilar of DOC_PILARES) {
      expect(DOC_PILAR_LABELS[pilar]).toBeTruthy();
    }
  });
});

describe("SLOT_PILAR", () => {
  it("covers every onboarding document slot", () => {
    for (const slot of ONBOARDING_DOCUMENT_SLOTS) {
      expect(SLOT_PILAR[slot.id]).toBe(slot.pilar);
    }
  });
});

describe("computeConsultantAttention", () => {
  it("matches by pilar_principal", () => {
    const result = computeConsultantAttention({
      ...base,
      pilares: ["receita"],
      pilarPrincipal: "receita",
    });
    expect(result.isMine).toBe(true);
    expect(result.reasons).toEqual([
      { kind: "pilar", pilar: "receita", which: "principal" },
    ]);
  });

  it("matches by pilar_secundario", () => {
    const result = computeConsultantAttention({
      ...base,
      pilares: ["pessoas"],
      pilarPrincipal: "receita",
      pilarSecundario: "pessoas",
    });
    expect(result.isMine).toBe(true);
    expect(result.reasons).toEqual([
      { kind: "pilar", pilar: "pessoas", which: "secundario" },
    ]);
  });

  it("matches by pending docs of a pilar the consultant covers", () => {
    const result = computeConsultantAttention({
      ...base,
      pilares: ["operacao"],
      pendingDocCountByPilar: { operacao: 2, receita: 1 },
    });
    expect(result.isMine).toBe(true);
    expect(result.reasons).toEqual([
      { kind: "docs", pilar: "operacao", count: 2 },
    ]);
  });

  it("gives financeiro docs to the financeiro specialist, not to gestao", () => {
    const financeiro = computeConsultantAttention({
      ...base,
      pilares: pilaresDeEspecialidades(["financeiro"]),
      pendingDocCountByPilar: { financeiro: 3, gestao: 1 },
    });
    expect(financeiro.isMine).toBe(true);
    expect(financeiro.reasons).toEqual([
      { kind: "docs", pilar: "financeiro", count: 3 },
    ]);

    const gestao = computeConsultantAttention({
      ...base,
      pilares: pilaresDeEspecialidades(["planejamento_estrategico"]),
      pendingDocCountByPilar: { financeiro: 3 },
    });
    expect(gestao.isMine).toBe(false);
    expect(gestao.reasons).toEqual([]);
  });

  it("derives pilar coverage from especialidades (comercial+marketing → receita once)", () => {
    const result = computeConsultantAttention({
      ...base,
      pilares: pilaresDeEspecialidades(["comercial", "marketing"]),
      pilarPrincipal: "receita",
      pendingDocCountByPilar: { receita: 2 },
    });
    expect(result.isMine).toBe(true);
    expect(result.reasons).toEqual([
      { kind: "pilar", pilar: "receita", which: "principal" },
      { kind: "docs", pilar: "receita", count: 2 },
    ]);
  });

  it("combines pilar and docs reasons", () => {
    const result = computeConsultantAttention({
      ...base,
      pilares: ["gestao", "receita", "financeiro"],
      pilarPrincipal: "gestao",
      pilarSecundario: "receita",
      pendingDocCountByPilar: { financeiro: 1 },
    });
    expect(result.isMine).toBe(true);
    expect(result.reasons).toEqual([
      { kind: "pilar", pilar: "gestao", which: "principal" },
      { kind: "pilar", pilar: "receita", which: "secundario" },
      { kind: "docs", pilar: "financeiro", count: 1 },
    ]);
  });

  it("returns false with empty coverage even when everything matches", () => {
    const result = computeConsultantAttention({
      ...base,
      pilares: [],
      pilarPrincipal: "gestao",
      pendingDocCountByPilar: { gestao: 5 },
    });
    expect(result.isMine).toBe(false);
    expect(result.reasons).toEqual([]);
  });

  it("returns false without pilar and without pending docs", () => {
    const result = computeConsultantAttention({
      ...base,
      pilares: ["gestao", "pessoas", "operacao", "receita"],
    });
    expect(result.isMine).toBe(false);
  });

  it("ignores invalid pilar strings coming from the DB", () => {
    const result = computeConsultantAttention({
      ...base,
      pilares: ["gestao"],
      pilarPrincipal: "marketing",
      pilarSecundario: "",
      pendingDocCountByPilar: { ["juridico" as never]: 2 },
    });
    expect(result.isMine).toBe(false);
    expect(result.reasons).toEqual([]);
  });

  it("ignores zero counts in pendingDocCountByPilar", () => {
    const result = computeConsultantAttention({
      ...base,
      pilares: ["operacao"],
      pendingDocCountByPilar: { operacao: 0 },
    });
    expect(result.isMine).toBe(false);
  });
});
