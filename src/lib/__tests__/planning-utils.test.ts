import { describe, it, expect } from "vitest";
import {
  computePhaseStatus,
  computeOverallProgress,
  initializeProgress,
} from "@/lib/planning-utils";
import type { FaseImplementacao } from "@/types/implementation-timeline";

const makeFase = (fase: number, execCount: number): FaseImplementacao => ({
  fase,
  nome: `Fase ${fase}`,
  periodo: `Mes ${fase}-${fase + 2}`,
  objetivo: "Objetivo",
  execucoes: Array.from({ length: execCount }, (_, i) => `Ação ${i + 1}`),
  resultado_esperado: "Resultado",
});

describe("computePhaseStatus", () => {
  it("returns 'pendente' when no progress exists", () => {
    const fase = makeFase(1, 3);
    expect(computePhaseStatus(fase, {})).toBe("pendente");
  });

  it("returns 'pendente' when all items are false", () => {
    const fase = makeFase(1, 3);
    expect(computePhaseStatus(fase, { "1": [false, false, false] })).toBe("pendente");
  });

  it("returns 'em_andamento' when some items are checked", () => {
    const fase = makeFase(1, 3);
    expect(computePhaseStatus(fase, { "1": [true, false, true] })).toBe("em_andamento");
  });

  it("returns 'completa' when all items are checked", () => {
    const fase = makeFase(1, 3);
    expect(computePhaseStatus(fase, { "1": [true, true, true] })).toBe("completa");
  });
});

describe("computeOverallProgress", () => {
  it("returns 0 when no progress", () => {
    const fases = [makeFase(1, 4), makeFase(2, 4)];
    expect(computeOverallProgress(fases, {})).toBe(0);
  });

  it("returns 50 when half items checked", () => {
    const fases = [makeFase(1, 2), makeFase(2, 2)];
    const progress = { "1": [true, true], "2": [false, false] };
    expect(computeOverallProgress(fases, progress)).toBe(50);
  });

  it("returns 100 when all items checked", () => {
    const fases = [makeFase(1, 2), makeFase(2, 3)];
    const progress = { "1": [true, true], "2": [true, true, true] };
    expect(computeOverallProgress(fases, progress)).toBe(100);
  });

  it("handles mixed phases correctly", () => {
    const fases = [makeFase(1, 4), makeFase(2, 4)];
    // 3 out of 8 = 37.5 → rounds to 38
    const progress = { "1": [true, true, true, false], "2": [false, false, false, false] };
    expect(computeOverallProgress(fases, progress)).toBe(38);
  });

  it("returns 0 for empty fases array", () => {
    expect(computeOverallProgress([], {})).toBe(0);
  });
});

describe("initializeProgress", () => {
  it("creates empty boolean arrays when no existing progress", () => {
    const fases = [makeFase(1, 3), makeFase(2, 2)];
    const result = initializeProgress(fases, null);
    expect(result).toEqual({
      "1": [false, false, false],
      "2": [false, false],
    });
  });

  it("preserves existing checked states", () => {
    const fases = [makeFase(1, 3)];
    const existing = { "1": [true, false, true] };
    const result = initializeProgress(fases, existing);
    expect(result).toEqual({ "1": [true, false, true] });
  });

  it("trims when existing is longer than current execucoes", () => {
    const fases = [makeFase(1, 2)];
    const existing = { "1": [true, true, true, false] };
    const result = initializeProgress(fases, existing);
    expect(result).toEqual({ "1": [true, true] });
  });

  it("extends with false when existing is shorter than current execucoes", () => {
    const fases = [makeFase(1, 4)];
    const existing = { "1": [true, true] };
    const result = initializeProgress(fases, existing);
    expect(result).toEqual({ "1": [true, true, false, false] });
  });

  it("handles missing phase keys in existing progress", () => {
    const fases = [makeFase(1, 2), makeFase(2, 2)];
    const existing = { "1": [true, false] };
    const result = initializeProgress(fases, existing);
    expect(result).toEqual({
      "1": [true, false],
      "2": [false, false],
    });
  });
});
