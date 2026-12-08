import { describe, expect, it } from "vitest";
import { natalAtivo } from "../useNatalAtivo";

describe("natalAtivo", () => {
  it("fica ligado de 1/nov a 6/jan", () => {
    expect(natalAtivo(new Date(2026, 10, 1))).toBe(true);
    expect(natalAtivo(new Date(2026, 11, 25))).toBe(true);
    expect(natalAtivo(new Date(2027, 0, 6))).toBe(true);
  });

  it("fica desligado fora da janela", () => {
    expect(natalAtivo(new Date(2026, 9, 31))).toBe(false);
    expect(natalAtivo(new Date(2027, 0, 7))).toBe(false);
    expect(natalAtivo(new Date(2026, 6, 15))).toBe(false);
  });

  it("?natal=1 força ligado e ?natal=0 força desligado", () => {
    expect(natalAtivo(new Date(2026, 6, 15), "natal=1")).toBe(true);
    expect(natalAtivo(new Date(2026, 11, 25), "natal=0")).toBe(false);
    expect(natalAtivo(new Date(2026, 11, 25), new URLSearchParams("natal=0"))).toBe(false);
    expect(natalAtivo(new Date(2026, 11, 25), "natal=xyz")).toBe(true);
  });
});
