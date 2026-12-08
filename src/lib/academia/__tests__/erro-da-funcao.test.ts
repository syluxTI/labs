import { describe, expect, it } from "vitest";
import { mensagemDaFuncao } from "@/lib/academia/erro-da-funcao";

/** O que o supabase-js entrega num não-2xx: `data` null e o Response no context. */
function erroDaSupabase(corpo: string, status = 400) {
  return {
    name: "FunctionsHttpError",
    message: "Edge Function returned a non-2xx status code",
    context: new Response(corpo, { status }),
  };
}

describe("mensagemDaFuncao", () => {
  // O caso real que motivou o arquivo: o admin clicou em gerar relatório e a
  // tela disse "non-2xx". A mensagem do servidor estava dentro do context o
  // tempo todo.
  it("lê o `error` que o servidor mandou no corpo", async () => {
    const m = await mensagemDaFuncao(erroDaSupabase(JSON.stringify({ error: "Sessão não concluída" })), "padrão");
    expect(m).toBe("Sessão não concluída");
  });

  it("aceita `message` quando é essa a chave", async () => {
    const m = await mensagemDaFuncao(erroDaSupabase(JSON.stringify({ message: "Chave da IA ausente" })), "padrão");
    expect(m).toBe("Chave da IA ausente");
  });

  it("corpo em texto puro também serve — já diz mais que 'non-2xx'", async () => {
    expect(await mensagemDaFuncao(erroDaSupabase("Function not found", 404), "padrão")).toBe(
      "Function not found",
    );
  });

  // Foi exatamente esta a resposta do stack local: 404 com corpo vazio quando a
  // função não está roteada. Sem o status, "padrão" não distinguiria isso de
  // um erro dentro da função.
  it("corpo vazio devolve o padrão COM o status", async () => {
    const m = await mensagemDaFuncao(erroDaSupabase("", 404), "Não foi possível gerar");
    expect(m).toBe("Não foi possível gerar (HTTP 404)");
  });

  it("não consome o corpo original", async () => {
    const erro = erroDaSupabase(JSON.stringify({ error: "primeiro" }));
    await mensagemDaFuncao(erro, "padrão");
    // Quem vier depois — o Sentry, por exemplo — ainda consegue ler.
    await expect(erro.context.text()).resolves.toContain("primeiro");
  });

  it("sem context, cai na mensagem do erro", async () => {
    expect(await mensagemDaFuncao({ message: "rede caiu" }, "padrão")).toBe("rede caiu");
  });

  it("erro sem forma nenhuma não quebra", async () => {
    expect(await mensagemDaFuncao(null, "padrão")).toBe("padrão");
    expect(await mensagemDaFuncao(undefined, "padrão")).toBe("padrão");
    expect(await mensagemDaFuncao("string solta", "padrão")).toBe("padrão");
  });

  it("corpo gigante é cortado, para não estourar o toast", async () => {
    const m = await mensagemDaFuncao(erroDaSupabase("x".repeat(5000)), "padrão");
    expect(m.length).toBe(300);
  });
});
