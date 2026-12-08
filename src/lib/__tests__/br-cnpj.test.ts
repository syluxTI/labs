import { describe, it, expect } from "vitest";
import { cnpjDigits, formatCNPJ, isValidCNPJ } from "../br-cnpj";

describe("br-cnpj", () => {
  describe("cnpjDigits", () => {
    it("strips non-digits and caps at 14", () => {
      expect(cnpjDigits("11.222.333/0001-81")).toBe("11222333000181");
      expect(cnpjDigits("112223330001810000")).toBe("11222333000181");
      expect(cnpjDigits("abc")).toBe("");
    });
  });

  describe("formatCNPJ", () => {
    it("applies the progressive mask", () => {
      expect(formatCNPJ("11222333000181")).toBe("11.222.333/0001-81");
      expect(formatCNPJ("11222")).toBe("11.222");
      expect(formatCNPJ("")).toBe("");
    });

    it("is idempotent on already-masked input", () => {
      expect(formatCNPJ("11.222.333/0001-81")).toBe("11.222.333/0001-81");
    });
  });

  describe("isValidCNPJ", () => {
    it("accepts exactly 14 digits, masked or not", () => {
      expect(isValidCNPJ("11222333000181")).toBe(true);
      expect(isValidCNPJ("11.222.333/0001-81")).toBe(true);
    });

    it("rejects anything that is not 14 digits", () => {
      expect(isValidCNPJ("1122233300018")).toBe(false);
      expect(isValidCNPJ("")).toBe(false);
      expect(isValidCNPJ("em média 45")).toBe(false);
    });
  });
});
