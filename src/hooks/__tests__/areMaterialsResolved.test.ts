import { describe, it, expect } from "vitest";
import { areMaterialsResolved } from "../useMaterialStatuses";

describe("areMaterialsResolved", () => {
  it("returns true for pilar with no materials", () => {
    expect(areMaterialsResolved("vendas", undefined)).toBe(true);
    expect(areMaterialsResolved("processos", {})).toBe(true);
  });

  it("returns false for pilar with materials but no statuses", () => {
    expect(areMaterialsResolved("compliance", undefined)).toBe(false);
    expect(areMaterialsResolved("compliance", {})).toBe(false);
  });

  it("returns true when all materials are resolved", () => {
    const allResolved: Record<string, { type: "uploaded" | "not_available" }> = {
      "contrato-social-estatuto": { type: "uploaded" },
      "certidoes-negativas": { type: "uploaded" },
      "codigo-de-etica-conduta": { type: "not_available" },
      "politica-de-privacidade-lgpd": { type: "uploaded" },
      "organograma-atualizado": { type: "not_available" },
    };

    expect(areMaterialsResolved("compliance", allResolved)).toBe(true);
  });

  it("returns false when some materials are missing", () => {
    const partial: Record<string, { type: "uploaded" | "not_available" }> = {
      "contrato-social-estatuto": { type: "uploaded" },
      "certidoes-negativas": { type: "uploaded" },
      // missing the other 3
    };

    expect(areMaterialsResolved("compliance", partial)).toBe(false);
  });

  it("returns true for financeiro when all 12 are resolved", () => {
    const allFinanceiro: Record<string, { type: "uploaded" | "not_available" }> = {
      "dre-dos-ultimos-3-meses": { type: "uploaded" },
      "estrutura-de-plano-de-contas-financeiro": { type: "uploaded" },
      "balanco-patrimonial": { type: "not_available" },
      "demonstrativo-de-faturamento-mensal": { type: "uploaded" },
      "estrutura-de-custos-fixos-e-variaveis": { type: "uploaded" },
      "controle-de-fluxo-de-caixa": { type: "uploaded" },
      "precificacao-dos-produtos-servicos": { type: "not_available" },
      "margem-por-produto": { type: "not_available" },
      "contratos-ou-modelos-de-comissionamento": { type: "uploaded" },
      "relatorios-de-inadimplencia": { type: "uploaded" },
      "projecoes-financeiras": { type: "not_available" },
      "orcamento": { type: "uploaded" },
    };

    expect(areMaterialsResolved("financeiro", allFinanceiro)).toBe(true);
  });

  it("returns true for unknown pilar (no materials defined)", () => {
    expect(areMaterialsResolved("unknown", undefined)).toBe(true);
  });

  // ─── Adversarial inputs ─────────────────────────────────────────
  // These cases catch the silent failure modes where a malformed
  // status entry slips into the metadata payload (legacy data,
  // partial migration, a future status type added without updating
  // the resolution check).

  it("treats a missing-from-map material as unresolved even when other materials are uploaded", () => {
    // Compliance has 5 required materials. Resolving 4 must not flip to true.
    const fourOfFive: Record<string, { type: "uploaded" | "not_available" }> = {
      "contrato-social-estatuto": { type: "uploaded" },
      "certidoes-negativas": { type: "uploaded" },
      "codigo-de-etica-conduta": { type: "uploaded" },
      "politica-de-privacidade-lgpd": { type: "uploaded" },
      // organograma-atualizado missing
    };
    expect(areMaterialsResolved("compliance", fourOfFive)).toBe(false);
  });

  it("ignores extra/unknown material IDs in the status map", () => {
    // All required materials uploaded PLUS a stale entry for a material
    // that's no longer in the pilar — function should still return true.
    const allPlusJunk: Record<string, { type: "uploaded" | "not_available" }> = {
      "contrato-social-estatuto": { type: "uploaded" },
      "certidoes-negativas": { type: "uploaded" },
      "codigo-de-etica-conduta": { type: "not_available" },
      "politica-de-privacidade-lgpd": { type: "uploaded" },
      "organograma-atualizado": { type: "not_available" },
      // Stale entries from a previous pilar configuration:
      "ancient-renamed-material": { type: "uploaded" },
      "another-stale-key": { type: "not_available" },
    };
    expect(areMaterialsResolved("compliance", allPlusJunk)).toBe(true);
  });

  it("treats a status with an unrecognized type as unresolved (defensive)", () => {
    // Future-proofing: if someone introduces a new status type like
    // 'requested' or 'in_review' without updating areMaterialsResolved,
    // those entries should NOT count as resolved until the check is
    // updated explicitly.
    const withUnknownType = {
      "contrato-social-estatuto": { type: "uploaded" },
      "certidoes-negativas": { type: "uploaded" },
      "codigo-de-etica-conduta": { type: "uploaded" },
      "politica-de-privacidade-lgpd": { type: "uploaded" },
      // @ts-expect-error -- intentionally invalid type
      "organograma-atualizado": { type: "requested" },
    } as Record<string, { type: "uploaded" | "not_available" }>;
    expect(areMaterialsResolved("compliance", withUnknownType)).toBe(false);
  });

  it("treats a malformed status entry (missing type) as unresolved", () => {
    const malformed = {
      "contrato-social-estatuto": { type: "uploaded" },
      "certidoes-negativas": { type: "uploaded" },
      "codigo-de-etica-conduta": { type: "uploaded" },
      "politica-de-privacidade-lgpd": { type: "uploaded" },
      // missing `type` entirely — represents partially-migrated data
      "organograma-atualizado": {} as { type: "uploaded" | "not_available" },
    };
    expect(areMaterialsResolved("compliance", malformed)).toBe(false);
  });
});
