import { describe, expect, it } from "vitest";
import {
  cabeNoLimite,
  documentoGuardado,
  ehDadosDoEntregavel,
  ehMensagemDoFilho,
  FONTE_FILHO,
  FONTE_PAI,
  mensagemDeAbertura,
  mensagemDeErro,
  mensagemDeFlush,
  mensagemDeResposta,
  montarSessao,
  type DadosDoEntregavel,
} from "@/lib/academia/entregavel-ponte";

describe("ehMensagemDoFilho", () => {
  it("aceita as mensagens com a fonte e o tipo do filho", () => {
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "ola" })).toBe(true);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "pronto" })).toBe(true);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "fechar" })).toBe(true);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "falhou-gravacao" })).toBe(true);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "gravar", id: 1, dados: {} })).toBe(true);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "perfis", id: 2, ids: ["a"] })).toBe(true);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "colecao", id: 3, nome: "x" })).toBe(true);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "ler", id: 4 })).toBe(true);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "salvar", id: 5, estado: {} })).toBe(true);
  });

  it("aceita o tema escuro vindo do pai", () => {
    expect(montarSessao({ tema: "dark" }).tema).toBe("dark");
    expect(montarSessao({ tema: "light" }).tema).toBe("light");
  });

  it("rejeita o que não vem do filho", () => {
    expect(ehMensagemDoFilho(null)).toBe(false);
    expect(ehMensagemDoFilho(undefined)).toBe(false);
    expect(ehMensagemDoFilho("ola")).toBe(false);
    expect(ehMensagemDoFilho(42)).toBe(false);
    expect(ehMensagemDoFilho({ tipo: "ola" })).toBe(false);
    expect(ehMensagemDoFilho({ fonte: FONTE_PAI, tipo: "ola" })).toBe(false);
    expect(ehMensagemDoFilho({ fonte: "outra-coisa", tipo: "ola" })).toBe(false);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: "sei-la" })).toBe(false);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO })).toBe(false);
    expect(ehMensagemDoFilho({ fonte: FONTE_FILHO, tipo: 7 })).toBe(false);
  });
});

describe("ehDadosDoEntregavel", () => {
  it("aceita o mapa vazio e os registros de texto e de json", () => {
    expect(ehDadosDoEntregavel({})).toBe(true);
    expect(ehDadosDoEntregavel({ a: { t: "s", v: "x" } })).toBe(true);
    expect(ehDadosDoEntregavel({ a: { t: "j", v: { qualquer: 1 } } })).toBe(true);
    expect(ehDadosDoEntregavel({ a: { t: "j", v: null } })).toBe(true);
    expect(
      ehDadosDoEntregavel({ a: { t: "s", v: "x" }, b: { t: "j", v: [1, 2] } }),
    ).toBe(true);
  });

  it("rejeita formas que não são o mapa de registros", () => {
    expect(ehDadosDoEntregavel([])).toBe(false);
    expect(ehDadosDoEntregavel([{ t: "s", v: "x" }])).toBe(false);
    expect(ehDadosDoEntregavel(null)).toBe(false);
    expect(ehDadosDoEntregavel(undefined)).toBe(false);
    expect(ehDadosDoEntregavel("cru")).toBe(false);
    expect(ehDadosDoEntregavel({ a: { t: "s", v: 123 } })).toBe(false);
    expect(ehDadosDoEntregavel({ a: { t: "x", v: 1 } })).toBe(false);
    expect(ehDadosDoEntregavel({ a: "cru" })).toBe(false);
    expect(ehDadosDoEntregavel({ a: null })).toBe(false);
  });
});

describe("montarSessao", () => {
  it("preenche os campos ausentes com os valores neutros", () => {
    expect(montarSessao({})).toEqual({
      userId: null,
      nome: "",
      email: "",
      empresa: "",
      ehEquipe: false,
      podeEscrever: false,
      tema: "light",
    });
    expect(montarSessao({ userId: null, nome: null, email: null, empresa: null })).toEqual({
      userId: null,
      nome: "",
      email: "",
      empresa: "",
      ehEquipe: false,
      podeEscrever: false,
      tema: "light",
    });
  });

  it("preserva os campos presentes", () => {
    expect(
      montarSessao({
        userId: "u-1",
        nome: "Karine Farias",
        email: "karine@acme.com.br",
        empresa: "Acme LTDA",
        ehEquipe: true,
        podeEscrever: true,
      }),
    ).toEqual({
      userId: "u-1",
      nome: "Karine Farias",
      email: "karine@acme.com.br",
      empresa: "Acme LTDA",
      ehEquipe: true,
      podeEscrever: true,
      tema: "light",
    });
  });
});

describe("mensagens do pai", () => {
  const sessao = montarSessao({ userId: "u-1", nome: "Karine Farias" });
  const dados: DadosDoEntregavel = { a: { t: "s", v: "x" } };

  it("a abertura leva a fonte do pai, a sessão e os dados", () => {
    expect(mensagemDeAbertura(sessao, dados)).toEqual({
      fonte: FONTE_PAI,
      tipo: "abrir",
      sessao,
      dados,
    });
  });

  it("a resposta de sucesso vem com ok true", () => {
    expect(mensagemDeResposta(9, { gravado: true })).toEqual({
      fonte: FONTE_PAI,
      tipo: "resposta",
      id: 9,
      ok: true,
      valor: { gravado: true },
    });
  });

  it("a resposta de erro vem com ok false e a mensagem", () => {
    expect(mensagemDeErro(9, "sem permissão")).toEqual({
      fonte: FONTE_PAI,
      tipo: "resposta",
      id: 9,
      ok: false,
      erro: "sem permissão",
    });
  });
});

describe("cabeNoLimite", () => {
  it("aceita um payload pequeno", () => {
    expect(cabeNoLimite({})).toBe(true);
    expect(cabeNoLimite({ a: { t: "s", v: "x" } })).toBe(true);
  });

  it("recusa um payload acima do limite", () => {
    const gigante: DadosDoEntregavel = { a: { t: "s", v: "z".repeat(2_000_000) } };
    expect(cabeNoLimite(gigante)).toBe(false);
  });
});

describe("mensagemDeFlush", () => {
  it("pede a gravacao imediata com a fonte do pai", () => {
    expect(mensagemDeFlush()).toEqual({ fonte: FONTE_PAI, tipo: "guardar-agora" });
  });
});

describe("documentoGuardado", () => {
  it("devolve o documento gravado sob a chave doc:", () => {
    const dados: DadosDoEntregavel = {
      "ag-plano-v1": { t: "s", v: "bruto" },
      "doc:planos/abc": { t: "j", v: { plano: { v: 1 }, resumo: { empresa: "Acme" } } },
    };
    expect(documentoGuardado(dados)).toEqual({ plano: { v: 1 }, resumo: { empresa: "Acme" } });
  });

  it("devolve null quando nao existe documento", () => {
    expect(documentoGuardado({})).toBeNull();
    expect(documentoGuardado({ outra: { t: "s", v: "x" } })).toBeNull();
  });

  it("ignora uma chave doc: que nao seja JSON decodificado", () => {
    expect(documentoGuardado({ "doc:planos/x": { t: "s", v: "texto" } })).toBeNull();
  });
});
