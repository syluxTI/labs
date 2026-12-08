import { afterEach, describe, expect, it, vi } from "vitest";
import { isNetworkError } from "../errors";

/** "Verifique a internet" só quando o problema é mesmo a conexão. */

afterEach(() => {
  vi.restoreAllMocks();
});

describe("isNetworkError", () => {
  it("falha do fetch, como o postgrest-js devolve (Chrome, Safari, Firefox)", () => {
    expect(isNetworkError({ code: "", message: "TypeError: Failed to fetch" })).toBe(true);
    expect(isNetworkError({ code: "", message: "TypeError: Load failed" })).toBe(true);
    expect(
      isNetworkError({ code: "", message: "TypeError: NetworkError when attempting to fetch resource." }),
    ).toBe(true);
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
  });

  it("erro do servidor não é de rede (tabela inexistente, permissão)", () => {
    expect(
      isNetworkError({
        code: "PGRST205",
        message: "Could not find the table 'match.swipes' in the schema cache",
      }),
    ).toBe(false);
    expect(isNetworkError({ code: "42501", message: "permission denied for table swipes" })).toBe(false);
  });

  it("aparelho offline conta como rede mesmo sem mensagem reconhecível", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(isNetworkError(new Error("qualquer coisa"))).toBe(true);
  });

  it("outros erros do app não são de rede", () => {
    expect(isNetworkError(new Error("Sessão expirada"))).toBe(false);
    expect(isNetworkError(null)).toBe(false);
  });
});
