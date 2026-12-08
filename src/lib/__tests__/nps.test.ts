import { describe, expect, it } from "vitest";
import {
  classifyNpsScore,
  computeNps,
  hasEnoughNpsSample,
  npsFromCounts,
  NPS_MIN_SAMPLE,
} from "@/lib/nps";

describe("hasEnoughNpsSample", () => {
  it("exige o mínimo de respostas", () => {
    expect(hasEnoughNpsSample(0)).toBe(false);
    expect(hasEnoughNpsSample(NPS_MIN_SAMPLE - 1)).toBe(false);
    expect(hasEnoughNpsSample(NPS_MIN_SAMPLE)).toBe(true);
    expect(hasEnoughNpsSample(NPS_MIN_SAMPLE + 10)).toBe(true);
  });

  it("uma única nota 6 daria −100 — por isso não é amostra publicável", () => {
    expect(computeNps([6])).toBe(-100);
    expect(hasEnoughNpsSample(1)).toBe(false);
  });
});

describe("classifyNpsScore", () => {
  it("classifica os thresholds de borda", () => {
    expect(classifyNpsScore(10)).toBe("promoter");
    expect(classifyNpsScore(9)).toBe("promoter");
    expect(classifyNpsScore(8)).toBe("neutral");
    expect(classifyNpsScore(7)).toBe("neutral");
    expect(classifyNpsScore(6)).toBe("detractor");
    expect(classifyNpsScore(0)).toBe("detractor");
  });
});

describe("npsFromCounts", () => {
  it("retorna null sem respostas", () => {
    expect(npsFromCounts(0, 0, 0)).toBeNull();
  });

  it("retorna 0 quando só há neutros", () => {
    expect(npsFromCounts(0, 0, 5)).toBe(0);
  });

  it("ignora neutros no denominador", () => {
    // 19P · 3N · 1D → (19−1)/(19+1) = 90 (fórmula antiga daria 78)
    expect(npsFromCounts(19, 1, 23)).toBe(90);
  });
});

describe("computeNps", () => {
  it("retorna null para lista vazia", () => {
    expect(computeNps([])).toBeNull();
  });

  it("retorna 0 quando só há neutros", () => {
    expect(computeNps([7, 8, 8])).toBe(0);
  });

  it("exclui neutros do denominador", () => {
    // 2P · 1N · 1D → (2−1)/(2+1) = 33 (fórmula antiga daria 25)
    expect(computeNps([10, 10, 8, 0])).toBe(33);
  });

  it("só promotores → 100; só detratores → −100", () => {
    expect(computeNps([9, 10])).toBe(100);
    expect(computeNps([0, 6])).toBe(-100);
  });

  it("promotores e detratores empatados → 0", () => {
    expect(computeNps([10, 0])).toBe(0);
  });
});
