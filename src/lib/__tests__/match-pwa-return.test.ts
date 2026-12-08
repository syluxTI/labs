import { afterEach, describe, expect, it, vi } from "vitest";
import {
  consumeMatchPwaPasswordReturn,
  markMatchPwaPasswordReturn,
  MATCH_PWA_LOGIN_PATH,
} from "../match-pwa-return";

/**
 * "Esqueci minha senha" pedido pelo PWA do Match: a tela de redefinição do
 * site volta para o login do app (e não para o /login), por até 24 h e uma
 * única vez.
 */

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
});

describe("retorno do PWA após redefinir a senha", () => {
  it("sem marca, segue o fluxo normal do site", () => {
    expect(consumeMatchPwaPasswordReturn()).toBeNull();
  });

  it("com marca, volta para o login do app — uma vez só", () => {
    markMatchPwaPasswordReturn();
    expect(consumeMatchPwaPasswordReturn()).toBe(MATCH_PWA_LOGIN_PATH);
    expect(consumeMatchPwaPasswordReturn()).toBeNull();
  });

  it("leva o destino pedido no login (ex.: a página de instalação do QR code)", () => {
    markMatchPwaPasswordReturn("/instalar");
    expect(consumeMatchPwaPasswordReturn()).toBe("/m/entrar?voltar=%2Finstalar");
  });

  it("destino que não é caminho do app é descartado", () => {
    markMatchPwaPasswordReturn("https://outro.site");
    expect(consumeMatchPwaPasswordReturn()).toBe(MATCH_PWA_LOGIN_PATH);
    markMatchPwaPasswordReturn("//outro.site");
    expect(consumeMatchPwaPasswordReturn()).toBe(MATCH_PWA_LOGIN_PATH);
  });

  it("aceita a marca no formato antigo (só o horário)", () => {
    window.localStorage.setItem("brl.matchPwa.passwordReturn", String(Date.now()));
    expect(consumeMatchPwaPasswordReturn()).toBe(MATCH_PWA_LOGIN_PATH);
  });

  it("marca com mais de 24 h é ignorada", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-19T10:00:00Z"));
    markMatchPwaPasswordReturn();
    vi.setSystemTime(new Date("2026-10-20T11:00:00Z"));
    expect(consumeMatchPwaPasswordReturn()).toBeNull();
  });
});
