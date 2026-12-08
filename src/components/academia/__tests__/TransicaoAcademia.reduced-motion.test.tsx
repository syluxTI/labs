import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import {
  TransicaoAcademiaProvider,
  useTransicaoAcademia,
} from "@/components/academia/TransicaoAcademia";

/**
 * ARQUIVO SEPARADO DE PROPÓSITO.
 *
 * O `useReducedMotion` do framer lê a preferência UMA VEZ por módulo, guarda em
 * estado de módulo (`hasReducedMotionListener` no `motion-dom`) e nunca mais
 * relê. Qualquer teste que monte um componente antes deste já congela o valor
 * em `false` — e o `src/test/setup.ts` devolve `matches: false` para tudo.
 *
 * Num arquivo próprio o registro de módulos nasce limpo, e o stub abaixo é
 * lido no primeiro mount. Sem essa separação, este teste passa sem testar
 * nada: ele exercita o caminho normal e só não percebe.
 */

function Botao({ acao }: { acao: () => void }) {
  const { atravessar } = useTransicaoAcademia();
  return (
    <button type="button" onClick={() => atravessar(acao)}>
      abrir
    </button>
  );
}

describe("travessia da Academia sob prefers-reduced-motion", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("não cobre a tela e executa a ação no mesmo instante", () => {
    const acao = vi.fn();
    render(
      <TransicaoAcademiaProvider>
        <Botao acao={acao} />
      </TransicaoAcademiaProvider>,
    );

    act(() => screen.getByRole("button", { name: "abrir" }).click());

    // Sem timer nenhum avançado: quem pediu menos movimento não espera 1,2s de
    // tela coberta para chegar no vídeo.
    expect(acao).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".fixed.inset-0.z-\\[60\\]")).toBeNull();
  });
});
