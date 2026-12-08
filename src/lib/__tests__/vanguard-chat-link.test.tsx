import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import {
  consumirPedidoAbrirChat,
  consumirPedidoEmpresa,
  guardarPedidoDoChat,
} from "@/lib/vanguard-chat-link";

/**
 * Links dos e-mails de aviso do chat do Vanguard. Logado, o pedido vem na URL;
 * deslogado, o Login perde a URL — o pedido fica na sessão da aba e vale uma
 * vez só.
 */

const auth = vi.hoisted(() => ({ isAuthenticated: false, isLoading: false, role: null }));
vi.mock("@/contexts/AuthContext", () => ({ useAuthContext: () => auth }));

const { VanguardDispatch } = await import("@/components/layout/VanguardDispatch");

beforeEach(() => {
  sessionStorage.clear();
});

describe("pedido do link — cliente (?chat=1)", () => {
  it("lê da URL", () => {
    expect(consumirPedidoAbrirChat("?chat=1")).toBe(true);
    expect(consumirPedidoAbrirChat("?outra=1")).toBe(false);
  });

  it("guardado antes do login vale uma vez, mesmo sem nada na URL", () => {
    guardarPedidoDoChat("?chat=1");
    expect(consumirPedidoAbrirChat("")).toBe(true);
    expect(consumirPedidoAbrirChat("")).toBe(false);
  });
});

describe("pedido do link — equipe (?empresa=<id>)", () => {
  it("lê da URL", () => {
    expect(consumirPedidoEmpresa("?empresa=c-1")).toBe("c-1");
    expect(consumirPedidoEmpresa("")).toBeNull();
  });

  it("guardado antes do login vale uma vez", () => {
    guardarPedidoDoChat("?empresa=c-1");
    expect(consumirPedidoEmpresa("")).toBe("c-1");
    expect(consumirPedidoEmpresa("")).toBeNull();
  });
});

describe("VanguardDispatch deslogado", () => {
  it("guarda o pedido do link antes de mandar para o login", () => {
    renderWithProviders(<VanguardDispatch />, {
      initialEntries: ["/vanguard/inbox?empresa=c-9"],
    });
    expect(consumirPedidoEmpresa("")).toBe("c-9");
  });

  it("sem pedido no link, não guarda nada", () => {
    renderWithProviders(<VanguardDispatch />, { initialEntries: ["/vanguard"] });
    expect(consumirPedidoAbrirChat("")).toBe(false);
    expect(consumirPedidoEmpresa("")).toBeNull();
  });
});
