import { describe, it, expect } from "vitest";
import { formatBRPhone } from "@/components/maestro/enrollment-form-helpers";

// formatBRPhone também é a máscara do telefone do perfil em /conta
// (Configuracoes.tsx) — o campo deve aceitar só números, com máscara BR.
describe("formatBRPhone", () => {
  it("descarta qualquer caractere não numérico", () => {
    expect(formatBRPhone("abc")).toBe("");
    expect(formatBRPhone("11a98765b4321")).toBe("(11) 98765-4321");
    expect(formatBRPhone("!@#$%")).toBe("");
  });

  it("aplica a máscara progressiva enquanto digita", () => {
    expect(formatBRPhone("1")).toBe("(1");
    expect(formatBRPhone("11")).toBe("(11");
    expect(formatBRPhone("1198")).toBe("(11) 98");
    expect(formatBRPhone("119876543")).toBe("(11) 9876-543");
    expect(formatBRPhone("1198765432")).toBe("(11) 9876-5432");
    expect(formatBRPhone("11987654321")).toBe("(11) 98765-4321");
  });

  it("limita a 11 dígitos", () => {
    expect(formatBRPhone("119876543210000")).toBe("(11) 98765-4321");
  });

  it("reformata um valor já mascarado sem duplicar a máscara", () => {
    expect(formatBRPhone("(11) 98765-4321")).toBe("(11) 98765-4321");
  });

  it("vazio e nulo viram string vazia", () => {
    expect(formatBRPhone("")).toBe("");
    expect(formatBRPhone(null as unknown as string)).toBe("");
  });
});
