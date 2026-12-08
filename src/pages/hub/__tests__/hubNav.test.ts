import { describe, expect, it } from "vitest";
import { getHubTabs } from "../hubNav";

const ids = (role: string | null) => getHubTabs(role).map((t) => t.id);

describe("getHubTabs — aba Onboarding", () => {
  it("admin, diretor e CS têm a aba", () => {
    for (const role of ["admin", "director", "cs"]) {
      expect(ids(role)).toContain("onboarding");
    }
  });

  it("CS tem a aba Usuários (a mesma do admin), não a Clientes", () => {
    expect(ids("cs")).toEqual([
      "cockpit",
      "usuarios",
      "cadastros",
      "onboarding",
      "configuracoes",
    ]);
    expect(ids("cs")).not.toContain("clientes");
  });

  it("consultor tem a aba (só consulta; o gate de escrita é do banco)", () => {
    expect(ids("consultant")).toEqual([
      "cockpit",
      "atividades",
      "clientes",
      "onboarding",
      "configuracoes",
    ]);
  });

  it("Configurações continua acessível pelo hash, mas fora do sidebar", () => {
    for (const role of ["admin", "director", "cs", "consultant"]) {
      const tab = getHubTabs(role).find((t) => t.id === "configuracoes");
      expect(tab?.hidden).toBe(true);
    }
  });

  it("cliente e sem papel não veem o Hub", () => {
    expect(ids("client")).toEqual([]);
    expect(ids(null)).toEqual([]);
  });
});
