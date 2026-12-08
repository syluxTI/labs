import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock encadeado do coreClient: from().select().in().eq() resolve com as
// rows configuradas por teste; captura os args pra assertar a query.
const { state } = vi.hoisted(() => ({
  state: {
    rows: [] as Array<{ engagement_id: string; slot: string }>,
    error: null as { message: string } | null,
    calls: [] as Array<{ method: string; args: unknown[] }>,
  },
}));

vi.mock("@/integrations/supabase/core-client", () => ({
  coreClient: {
    from: (...args: unknown[]) => {
      state.calls.push({ method: "from", args });
      const chain = {
        select: (...a: unknown[]) => {
          state.calls.push({ method: "select", args: a });
          return chain;
        },
        in: (...a: unknown[]) => {
          state.calls.push({ method: "in", args: a });
          return chain;
        },
        eq: (...a: unknown[]) => {
          state.calls.push({ method: "eq", args: a });
          return Promise.resolve({ data: state.rows, error: state.error });
        },
      };
      return chain;
    },
  },
}));

import { fetchPendingDocsByEngagement } from "../usePendingDocReviews";

describe("fetchPendingDocsByEngagement", () => {
  beforeEach(() => {
    state.rows = [];
    state.error = null;
    state.calls = [];
  });

  it("returns an empty map without querying when there are no engagement ids", async () => {
    const result = await fetchPendingDocsByEngagement([]);
    expect(result.size).toBe(0);
    expect(state.calls).toEqual([]);
  });

  // O filtro analysis_status='pending' é também o que mantém os markers
  // "não possui" (BRL-314, analysis_status='not_available') fora do
  // pipeline de pendências do consultor — não afrouxar sem revisar isso.
  it("queries only pending docs of the given engagements", async () => {
    await fetchPendingDocsByEngagement(["eng-1", "eng-2"]);
    expect(state.calls).toEqual([
      { method: "from", args: ["onboarding_documents"] },
      { method: "select", args: ["engagement_id, slot"] },
      { method: "in", args: ["engagement_id", ["eng-1", "eng-2"]] },
      { method: "eq", args: ["analysis_status", "pending"] },
    ]);
  });

  it("aggregates counts by engagement and by the slot's pilar", async () => {
    state.rows = [
      { engagement_id: "eng-1", slot: "dre" }, // financeiro
      { engagement_id: "eng-1", slot: "fluxo_de_caixa" }, // financeiro
      { engagement_id: "eng-1", slot: "organograma_empresa" }, // pessoas
      { engagement_id: "eng-2", slot: "funil_vendas_atual" }, // receita
    ];

    const result = await fetchPendingDocsByEngagement(["eng-1", "eng-2"]);

    expect(result.get("eng-1")).toEqual({
      total: 3,
      byPilar: { financeiro: 2, pessoas: 1 },
    });
    expect(result.get("eng-2")).toEqual({
      total: 1,
      byPilar: { receita: 1 },
    });
  });

  it("ignores unknown slots safely", async () => {
    state.rows = [
      { engagement_id: "eng-1", slot: "slot_que_nao_existe" },
      { engagement_id: "eng-1", slot: "dre" },
    ];

    const result = await fetchPendingDocsByEngagement(["eng-1"]);

    expect(result.get("eng-1")).toEqual({
      total: 1,
      byPilar: { financeiro: 1 },
    });
  });

  it("propagates query errors", async () => {
    state.error = { message: "boom" };
    await expect(fetchPendingDocsByEngagement(["eng-1"])).rejects.toEqual({
      message: "boom",
    });
  });
});
