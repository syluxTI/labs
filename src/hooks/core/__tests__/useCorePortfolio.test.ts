import { describe, it, expect } from "vitest";
import { buildPortfolioTrends } from "@/hooks/core/useCorePortfolio";

const WEEKS = [
  "2026-01-08T00:00:00.000Z",
  "2026-01-15T00:00:00.000Z",
  "2026-01-22T00:00:00.000Z",
];

describe("buildPortfolioTrends", () => {
  it("reconstructs active/onboarding/completed counts per week from timestamps", () => {
    const engagements = [
      // A: criado, nunca iniciado → onboarding em todas as semanas
      { created_at: "2026-01-05", started_at: null, completed_at: null },
      // B: criado, inicia na semana 2 → onboarding(1), active(2,3)
      { created_at: "2026-01-05", started_at: "2026-01-10", completed_at: null },
      // C: inicia sem 2, conclui sem 3 → onboarding(1), active(2), completed(3)
      { created_at: "2026-01-05", started_at: "2026-01-10", completed_at: "2026-01-20" },
    ];

    const t = buildPortfolioTrends(engagements, [], [], WEEKS);

    expect(t.map((b) => b.onboarding)).toEqual([3, 1, 1]);
    expect(t.map((b) => b.active)).toEqual([0, 2, 1]);
    expect(t.map((b) => b.completed)).toEqual([0, 0, 1]);
  });

  it("ignores engagements created after the week end", () => {
    const engagements = [
      { created_at: "2026-01-20", started_at: null, completed_at: null },
    ];
    const t = buildPortfolioTrends(engagements, [], [], WEEKS);
    expect(t.map((b) => b.onboarding)).toEqual([0, 0, 1]);
  });

  it("computes execution rate as cumulative done over current total", () => {
    const plan = [
      { status: "done", completed_at: "2026-01-12" },
      { status: "done", completed_at: "2026-01-21" },
      { status: "in_progress", completed_at: null },
      { status: "backlog", completed_at: null },
    ];
    const t = buildPortfolioTrends([], plan, [], WEEKS);
    expect(t.map((b) => b.executionRate)).toEqual([0, 0.25, 0.5]);
  });

  it("returns null execution rate when there are no plan actions", () => {
    const t = buildPortfolioTrends([], [], [], WEEKS);
    expect(t.every((b) => b.executionRate === null)).toBe(true);
  });

  it("computes cumulative NPS, null until the first response", () => {
    const nps = [
      { score: 10, created_at: "2026-01-11" },
      { score: 0, created_at: "2026-01-19" },
    ];
    const t = buildPortfolioTrends([], [], nps, WEEKS);
    // sem 1: nenhuma resposta → null; sem 2: [10] → 100; sem 3: [10,0] → 0
    expect(t.map((b) => b.nps)).toEqual([null, 100, 0]);
  });

  it("excludes neutrals from the NPS denominator (BRL-279)", () => {
    const nps = [
      { score: 10, created_at: "2026-01-11" },
      { score: 8, created_at: "2026-01-19" },
    ];
    const t = buildPortfolioTrends([], [], nps, WEEKS);
    // sem 3: [10,8] → 1P·1N·0D → (1−0)/(1+0) = 100 (fórmula antiga daria 50)
    expect(t.map((b) => b.nps)).toEqual([null, 100, 100]);
  });
});
