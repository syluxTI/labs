import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import confetti from "canvas-confetti";
import { useVanguardConfetti } from "../useVanguardConfetti";

vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

/**
 * A guarda de `prefers-reduced-motion` vive dentro do hook, e não em cada
 * chamador — porque quando era responsabilidade de quem chama, metade dos
 * lugares esqueceu.
 *
 * Este teste existe para a regra não voltar a se perder em silêncio: confete em
 * tela cheia para quem pediu menos movimento é o tipo de defeito que ninguém
 * reporta e que afeta justamente quem tem sensibilidade vestibular.
 */

/** O setup global mocka matchMedia com `matches: false`; aqui invertemos. */
function pedirMenosMovimento(ativo: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: ativo && query.includes("reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });
}

describe("useVanguardConfetti", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    pedirMenosMovimento(false);
  });

  it("dispara quando o movimento é permitido", () => {
    pedirMenosMovimento(false);
    renderHook(() => useVanguardConfetti(true));
    expect(confetti).toHaveBeenCalled();
  });

  it("não dispara nada com prefers-reduced-motion", () => {
    pedirMenosMovimento(true);
    renderHook(() => useVanguardConfetti(true));
    expect(confetti).not.toHaveBeenCalled();
  });

  it("não dispara quando inativo", () => {
    pedirMenosMovimento(false);
    renderHook(() => useVanguardConfetti(false));
    expect(confetti).not.toHaveBeenCalled();
  });

  // O onAutoDismiss costuma fechar um overlay ou limpar estado. Engolir a
  // chamada junto com o confete deixaria a tela presa para quem pediu menos
  // movimento — trocaria um problema de acessibilidade por outro pior.
  it("ainda chama onAutoDismiss sem movimento", () => {
    pedirMenosMovimento(true);
    const aoFechar = vi.fn();
    renderHook(() =>
      useVanguardConfetti(true, { autoDismissMs: 2000, onAutoDismiss: aoFechar }),
    );
    expect(aoFechar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(aoFechar).toHaveBeenCalledTimes(1);
    expect(confetti).not.toHaveBeenCalled();
  });
});
