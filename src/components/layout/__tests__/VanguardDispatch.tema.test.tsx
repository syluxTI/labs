import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import { VanguardDispatch } from "@/components/layout/VanguardDispatch";

/**
 * O Vanguard era o único produto na paleta clara. A classe `dark` precisa ir no
 * <html> (os portais do Radix montam no document.body, fora da árvore do
 * componente) e precisa sair no unmount — menos quando o tema escuro já estava
 * ligado por outro shell (Hub/Core), caso em que tirar apagaria o tema deles.
 *
 * `isLoading: true` mantém o dispatch na tela de carregamento: o efeito do tema
 * roda, e nenhuma das ~46 rotas lazy é montada.
 */

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ isAuthenticated: false, isLoading: true, role: null }),
}));

const root = document.documentElement;

afterEach(() => {
  root.classList.remove("dark");
});

describe("VanguardDispatch · tema", () => {
  it("liga o dark no <html> enquanto está montado e desliga ao sair", () => {
    const { unmount } = renderWithProviders(<VanguardDispatch />);
    expect(root.classList.contains("dark")).toBe(true);

    unmount();
    expect(root.classList.contains("dark")).toBe(false);
  });

  it("não apaga o dark de quem já tinha ligado", () => {
    root.classList.add("dark");

    const { unmount } = renderWithProviders(<VanguardDispatch />);
    expect(root.classList.contains("dark")).toBe(true);

    unmount();
    expect(root.classList.contains("dark")).toBe(true);
  });
});
