import { describe, it, expect } from "vitest";
import {
  getMatchDisplayName,
  compareByMatchDisplayName,
} from "@/components/match/display-name";

// Só o que o comparator precisa ler — o resto do profile é irrelevante aqui.
function profile(
  display_name: string | null,
  company?: { trading_name?: string | null; name?: string | null } | null,
) {
  return {
    display_name,
    company: company
      ? { trading_name: company.trading_name ?? null, name: company.name ?? null }
      : null,
  } as any;
}

function sortedNames(list: any[]): string[] {
  return [...list].sort(compareByMatchDisplayName).map((p) => getMatchDisplayName(p));
}

describe("compareByMatchDisplayName", () => {
  it("ordena alfabeticamente pelo nome exibido", () => {
    const list = [profile("Zebra Ltda"), profile("Alpha SA"), profile("Móveis BR")];
    expect(sortedNames(list)).toEqual(["Alpha SA", "Móveis BR", "Zebra Ltda"]);
  });

  it("ignora acento e caixa na comparação", () => {
    const list = [profile("Ativa"), profile("ÁTICA"), profile("atacado")];
    expect(sortedNames(list)).toEqual(["atacado", "ÁTICA", "Ativa"]);
  });

  it("ordena números como números, não como texto", () => {
    const list = [profile("Loja 10"), profile("Loja 2")];
    expect(sortedNames(list)).toEqual(["Loja 2", "Loja 10"]);
  });

  it("usa o display_name do perfil, não o nome da empresa", () => {
    // Se ordenasse pelo trading_name, "Zeta" viria antes de "Alpha".
    const list = [
      profile("Alpha", { trading_name: "Zeta Comércio" }),
      profile(null, { trading_name: "Beta Comércio" }),
    ];
    expect(sortedNames(list)).toEqual(["Alpha", "Beta Comércio"]);
  });

  it("cai no fallback da empresa quando não há display_name", () => {
    const list = [
      profile(null, { trading_name: null, name: "Gama LTDA" }),
      profile("   ", { trading_name: "Delta" }),
    ];
    expect(sortedNames(list)).toEqual(["Delta", "Gama LTDA"]);
  });
});
