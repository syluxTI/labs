import { afterEach, describe, expect, it, vi } from "vitest";
import { isMobileDevice, matchWebToPwaPath } from "../web-to-pwa";

/**
 * CELULAR NO MATCH WEB → APP (/m)
 *
 * Quem abre /match num aparelho móvel vai para o endereço equivalente em /m.
 * Admin não tem versão no app e fica no web. A detecção é pelo aparelho
 * (user agent), não pela largura da janela.
 */

function setUA(ua: string, uaDataMobile?: boolean) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
  Object.defineProperty(navigator, "userAgentData", {
    configurable: true,
    value: uaDataMobile === undefined ? undefined : { mobile: uaDataMobile },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(navigator, "userAgentData", { configurable: true, value: undefined });
});

describe("isMobileDevice", () => {
  it("reconhece Android e iPhone pelo user agent", () => {
    setUA("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36");
    expect(isMobileDevice()).toBe(true);
    setUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1");
    expect(isMobileDevice()).toBe(true);
  });

  it("confia no userAgentData.mobile quando existe", () => {
    setUA("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124 Safari/537.36", true);
    expect(isMobileDevice()).toBe(true);
  });

  it("computador (Windows / Mac sem toque) não é móvel", () => {
    setUA("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36", false);
    expect(isMobileDevice()).toBe(false);
    setUA("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15");
    expect(isMobileDevice()).toBe(false);
  });
});

describe("matchWebToPwaPath", () => {
  it.each([
    ["/match", "/m/descobrir"],
    ["/match/", "/m/descobrir"],
    ["/match/buscar", "/m/buscar"],
    ["/match/empresa/abc-123", "/m/empresa/abc-123"],
    ["/match/matches", "/m/matches"],
    ["/match/mensagens", "/m/conversas"],
    ["/match/mensagens/t-9", "/m/conversas/t-9"],
    ["/match/eventos", "/m/eventos"],
    ["/match/indicacoes", "/m/perfil/indicacoes"],
    ["/match/perfil", "/m/perfil"],
    ["/match/perfil/editar", "/m/perfil/editar"],
    ["/match/perfil/editar/setores", "/m/perfil/editar/setores"],
    ["/match/perfil/produtos/novo", "/m/perfil/produtos/novo"],
    ["/match/perfil/app", "/m/perfil/instalar"],
    ["/match/bem-vindo", "/m/bem-vindo"],
    ["/match/empresas", "/m/descobrir"],
    ["/match/recomendacoes", "/m/descobrir"],
    ["/match/algo-que-nao-existe", "/m/descobrir"],
  ])("%s → %s", (web, pwa) => {
    expect(matchWebToPwaPath(web)).toBe(pwa);
  });

  it("preserva a query string", () => {
    expect(matchWebToPwaPath("/match/buscar", "?q=padaria")).toBe("/m/buscar?q=padaria");
  });

  it("admin fica no web", () => {
    expect(matchWebToPwaPath("/match/admin")).toBeNull();
    expect(matchWebToPwaPath("/match/admin/membros")).toBeNull();
  });

  it("fora de /match não redireciona", () => {
    expect(matchWebToPwaPath("/core")).toBeNull();
    expect(matchWebToPwaPath("/matchmaking")).toBeNull();
  });
});
