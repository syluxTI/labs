import { describe, expect, it } from "vitest";
import { comVolta, destinoDaQuery, destinoSeguro, linkDaPaginaDeInstalacao } from "../voltar";

describe("destinoSeguro (?voltar= do login)", () => {
  it.each(["/instalar", "/conversas/abc", "/matches?aba=mutuos", "/perfil/editar/setores"])("aceita %s", (v) => {
    expect(destinoSeguro(v)).toBe(v);
  });

  it.each([
    ["vazio", ""],
    ["sem barra", "instalar"],
    ["outro site", "https://golpe.com"],
    ["protocolo relativo", "//golpe.com"],
    ["barra invertida", "/\\golpe.com"],
    ["javascript", "javascript:alert(1)"],
    ["com espaço", "/instalar agora"],
    ["quebra de linha no meio", "/insta\nlar"],
    ["caractere de controle", "/insta\u0007lar"],
    ["o próprio login", "/entrar"],
    ["login com query", "/entrar?voltar=/instalar"],
    ["esqueci a senha", "/esqueci-senha"],
    ["longo demais", `/${"a".repeat(400)}`],
  ])("recusa %s", (_nome, v) => {
    expect(destinoSeguro(v)).toBeNull();
  });

  it("lê da query string", () => {
    expect(destinoDaQuery("?voltar=%2Finstalar")).toBe("/instalar");
    expect(destinoDaQuery("?voltar=https%3A%2F%2Fgolpe.com")).toBeNull();
    expect(destinoDaQuery("")).toBeNull();
  });

  it("monta o link com a volta (ou sem nada quando não há destino válido)", () => {
    expect(comVolta("/entrar", "/instalar")).toBe("/entrar?voltar=%2Finstalar");
    expect(comVolta("/entrar", null)).toBe("/entrar");
    expect(comVolta("/entrar", "//golpe.com")).toBe("/entrar");
  });

  it("link público da página de instalação", () => {
    expect(linkDaPaginaDeInstalacao("https://brllabs.com.br")).toBe("https://brllabs.com.br/m/instalar");
  });
});
