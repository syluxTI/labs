import { describe, it, expect } from "vitest";
import { edgeFunctionErrorMessage } from "@/lib/edge-function-error";

describe("edgeFunctionErrorMessage", () => {
  it("extrai a mensagem do JSON quando o context é um Response (FunctionsHttpError)", async () => {
    const error = {
      context: new Response(JSON.stringify({ error: "Este email já está em uso por outro usuário." }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      }),
    };
    expect(await edgeFunctionErrorMessage(error, "fallback")).toBe(
      "Este email já está em uso por outro usuário.",
    );
  });

  it("cai no fallback quando o context não é um Response (FunctionsFetchError de rede/CORS)", async () => {
    const error = { context: new TypeError("NetworkError when attempting to fetch resource.") };
    expect(await edgeFunctionErrorMessage(error, "Erro ao solicitar")).toBe("Erro ao solicitar");
  });

  it("cai no fallback sem context, com error nulo e com corpo não-JSON", async () => {
    expect(await edgeFunctionErrorMessage({}, "fb")).toBe("fb");
    expect(await edgeFunctionErrorMessage(null, "fb")).toBe("fb");
    const htmlBody = { context: new Response("<html>Bad Gateway</html>", { status: 502 }) };
    expect(await edgeFunctionErrorMessage(htmlBody, "fb")).toBe("fb");
  });

  it("cai no fallback quando o JSON não tem campo error", async () => {
    const error = {
      context: new Response(JSON.stringify({ message: "outro formato" }), {
        headers: { "Content-Type": "application/json" },
      }),
    };
    expect(await edgeFunctionErrorMessage(error, "fb")).toBe("fb");
  });
});
