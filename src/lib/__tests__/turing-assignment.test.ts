import { describe, it, expect } from "vitest";
import {
  assignParticipants,
  mulberry32,
  type TuringAssignmentPersona,
} from "@/lib/turing-assignment";

function makePersonas(
  configs: Array<{ id: string; hasHuman: boolean; capacity: number }>,
): TuringAssignmentPersona[] {
  return configs.map((c) => ({
    id: c.id,
    human_user_id: c.hasHuman ? `human-${c.id}` : null,
    human_capacity: c.capacity,
  }));
}

function makeClientIds(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `client-${i}`);
}

describe("assignParticipants", () => {
  it("throws when personas is empty", () => {
    expect(() => assignParticipants(["c1"], [])).toThrow();
  });

  it("assigns exactly one row per client", () => {
    const personas = makePersonas([
      { id: "A", hasHuman: true, capacity: 3 },
      { id: "B", hasHuman: true, capacity: 3 },
      { id: "C", hasHuman: true, capacity: 3 },
    ]);
    const clients = makeClientIds(100);
    const result = assignParticipants(clients, personas, mulberry32(42));
    expect(result).toHaveLength(100);
    expect(new Set(result.map((r) => r.client_user_id)).size).toBe(100);
  });

  it("caps the human-routed count per persona at human_capacity", () => {
    const personas = makePersonas([
      { id: "A", hasHuman: true, capacity: 3 },
      { id: "B", hasHuman: true, capacity: 3 },
      { id: "C", hasHuman: true, capacity: 3 },
    ]);
    const result = assignParticipants(makeClientIds(600), personas, mulberry32(1));
    const counts: Record<string, number> = { A: 0, B: 0, C: 0 };
    for (const r of result) if (r.mode === "human") counts[r.persona_id]++;
    expect(counts.A).toBeLessThanOrEqual(3);
    expect(counts.B).toBeLessThanOrEqual(3);
    expect(counts.C).toBeLessThanOrEqual(3);
  });

  it("fills human capacity whenever it is not exhausted", () => {
    const personas = makePersonas([
      { id: "A", hasHuman: true, capacity: 3 },
      { id: "B", hasHuman: true, capacity: 3 },
      { id: "C", hasHuman: true, capacity: 3 },
    ]);
    const result = assignParticipants(makeClientIds(600), personas, mulberry32(99));
    const humanCount = result.filter((r) => r.mode === "human").length;
    expect(humanCount).toBe(9);
    expect(result.filter((r) => r.mode === "ai")).toHaveLength(591);
  });

  it("routes humans to persona's human_user_id and AI to null", () => {
    const personas = makePersonas([{ id: "A", hasHuman: true, capacity: 3 }]);
    const result = assignParticipants(makeClientIds(10), personas, mulberry32(7));
    for (const r of result) {
      if (r.mode === "human") expect(r.routed_human_user_id).toBe("human-A");
      else expect(r.routed_human_user_id).toBeNull();
    }
  });

  it("gives a persona without human_user_id zero human routes", () => {
    const personas = makePersonas([
      { id: "A", hasHuman: false, capacity: 10 },
      { id: "B", hasHuman: true, capacity: 2 },
    ]);
    const result = assignParticipants(makeClientIds(100), personas, mulberry32(13));
    expect(result.filter((r) => r.persona_id === "A" && r.mode === "human")).toHaveLength(0);
    expect(
      result.filter((r) => r.persona_id === "B" && r.mode === "human").length,
    ).toBeLessThanOrEqual(2);
  });

  it("is deterministic with the same seed", () => {
    const personas = makePersonas([
      { id: "A", hasHuman: true, capacity: 3 },
      { id: "B", hasHuman: true, capacity: 3 },
      { id: "C", hasHuman: true, capacity: 3 },
    ]);
    const clients = makeClientIds(50);
    expect(assignParticipants(clients, personas, mulberry32(123))).toEqual(
      assignParticipants(clients, personas, mulberry32(123)),
    );
  });

  it("distributes clients roughly uniformly across personas", () => {
    const personas = makePersonas([
      { id: "A", hasHuman: false, capacity: 0 },
      { id: "B", hasHuman: false, capacity: 0 },
      { id: "C", hasHuman: false, capacity: 0 },
    ]);
    const result = assignParticipants(makeClientIds(600), personas, mulberry32(2026));
    const counts: Record<string, number> = { A: 0, B: 0, C: 0 };
    for (const r of result) counts[r.persona_id]++;
    for (const k of ["A", "B", "C"]) {
      expect(counts[k]).toBeGreaterThan(150);
      expect(counts[k]).toBeLessThan(250);
    }
  });

  it("enforces mode/routed_human_user_id invariant", () => {
    const personas = makePersonas([
      { id: "A", hasHuman: true, capacity: 1 },
      { id: "B", hasHuman: false, capacity: 5 },
    ]);
    const result = assignParticipants(makeClientIds(20), personas, mulberry32(55));
    for (const r of result) {
      if (r.mode === "human") expect(r.routed_human_user_id).not.toBeNull();
      else expect(r.routed_human_user_id).toBeNull();
    }
  });
});
