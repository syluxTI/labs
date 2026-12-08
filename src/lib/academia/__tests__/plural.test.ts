import { describe, expect, it } from "vitest";
import { plural } from "@/lib/academia/plural";

describe("plural", () => {
  it("usa o singular só no um", () => {
    expect(plural(1, "atividade", "atividades")).toBe("1 atividade");
  });

  it("usa o plural de dois em diante", () => {
    expect(plural(2, "atividade", "atividades")).toBe("2 atividades");
    expect(plural(17, "atividade", "atividades")).toBe("17 atividades");
  });

  // O caso que separa os três critérios espalhados pelo repositório: com
  // `> 1` sairia "0 atividade".
  it("zero é PLURAL em português", () => {
    expect(plural(0, "atividade", "atividades")).toBe("0 atividades");
  });

  // Concatenar "s" não daria conta — é por isso que as duas formas entram
  // inteiras.
  it("aguenta plural irregular", () => {
    expect(plural(3, "questão", "questões")).toBe("3 questões");
    expect(plural(1, "questão", "questões")).toBe("1 questão");
  });
});
