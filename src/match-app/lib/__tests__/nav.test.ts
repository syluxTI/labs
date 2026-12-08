import { describe, expect, it } from "vitest";
import { PWA_NAV, WEB_NAV } from "../nav";
import { isLockedMatchPath } from "@/hooks/match/useMatchSectionsLock";

// As telas do PWA também rodam no Match web: cada destino existe nos dois,
// com a URL de cada um (o web sempre sob /match).

const resolve = (nav: typeof PWA_NAV) =>
  Object.fromEntries(
    Object.entries(nav.paths).map(([k, v]) => [k, typeof v === "function" ? v("ID") : v]),
  );

describe("mapa de rotas do Match", () => {
  it("PWA e web têm os mesmos destinos", () => {
    expect(Object.keys(WEB_NAV.paths).sort()).toEqual(Object.keys(PWA_NAV.paths).sort());
  });

  it("no web tudo fica sob /match; no PWA, sem prefixo (basename /m)", () => {
    for (const url of Object.values(resolve(WEB_NAV))) expect(url).toMatch(/^\/match(\/|$)/);
    for (const url of Object.values(resolve(PWA_NAV))) expect(url).not.toMatch(/^\/(m|match)\//);
  });

  it("caminhos com parâmetro", () => {
    expect(WEB_NAV.paths.conversa("t1")).toBe("/match/mensagens/t1");
    expect(WEB_NAV.paths.empresa("c1")).toBe("/match/empresa/c1");
    expect(PWA_NAV.paths.conversa("t1")).toBe("/conversas/t1");
    expect(PWA_NAV.paths.produto("novo")).toBe("/perfil/produtos/novo");
    expect(WEB_NAV.paths.eventos).toBe("/match/eventos");
    expect(PWA_NAV.paths.eventos).toBe("/eventos");
  });
});

describe("isLockedMatchPath (lock temporário das seções sociais)", () => {
  it("bloqueia o Descobrir (a raiz) e as seções sociais", () => {
    for (const p of ["/match", "/match/", "/match/buscar", "/match/empresa/x", "/match/matches", "/match/mensagens/t", "/match/indicacoes"]) {
      expect(isLockedMatchPath(p)).toBe(true);
    }
  });

  it("deixa o Perfil, o cadastro guiado e o admin livres", () => {
    for (const p of ["/match/perfil", "/match/perfil/editar/fotos", "/match/bem-vindo", "/match/admin"]) {
      expect(isLockedMatchPath(p)).toBe(false);
    }
  });
});
