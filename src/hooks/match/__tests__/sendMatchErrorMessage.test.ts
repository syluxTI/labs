import { describe, expect, it } from "vitest";
import { sendMatchErrorMessage } from "../useMatchInterests";

// Erro ao dar match: o cliente vê o motivo da função quando ela explica, e
// uma frase compreensível no lugar dos erros técnicos do supabase-js.

describe("sendMatchErrorMessage", () => {
  it("falha de rede vira 'sem conexão'", () => {
    expect(sendMatchErrorMessage({ message: "Failed to send a request to the Edge Function" })).toBe(
      "Sem conexão. Verifique a internet e tente de novo.",
    );
    expect(sendMatchErrorMessage(new TypeError("Failed to fetch"))).toBe("Sem conexão. Verifique a internet e tente de novo.");
  });

  it("erro genérico do supabase-js não chega ao cliente", () => {
    expect(sendMatchErrorMessage({ message: "Edge Function returned a non-2xx status code" })).toBe(
      "Não foi possível enviar o match agora. Tente de novo em instantes.",
    );
    expect(sendMatchErrorMessage(null)).toBe("Não foi possível enviar o match agora. Tente de novo em instantes.");
  });

  it("mensagem da função passa como está", () => {
    expect(sendMatchErrorMessage({ message: "Esta empresa ainda não publicou o perfil." })).toBe(
      "Esta empresa ainda não publicou o perfil.",
    );
  });
});
