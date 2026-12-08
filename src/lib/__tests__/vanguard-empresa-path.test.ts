import { describe, it, expect } from "vitest";
import { vanguardEmpresaPath } from "../vanguard-empresa-path";

describe("vanguardEmpresaPath", () => {
  it("admin e diretor abrem a página do portal admin", () => {
    expect(vanguardEmpresaPath("admin", "c1")).toBe("/vanguard/empresas/c1");
    expect(vanguardEmpresaPath("director", "c1")).toBe("/vanguard/empresas/c1");
  });

  it("consultor e CS abrem a página do portal do consultor", () => {
    expect(vanguardEmpresaPath("consultant", "c1")).toBe("/vanguard/empresa/c1");
    expect(vanguardEmpresaPath("cs", "c1")).toBe("/vanguard/empresa/c1");
  });

  it("papel desconhecido cai no portal do consultor (nunca na rota admin)", () => {
    expect(vanguardEmpresaPath(null, "c1")).toBe("/vanguard/empresa/c1");
    expect(vanguardEmpresaPath(undefined, "c1")).toBe("/vanguard/empresa/c1");
  });
});
