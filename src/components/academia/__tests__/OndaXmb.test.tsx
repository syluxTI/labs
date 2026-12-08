import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { OndaXmb } from "@/components/academia/OndaXmb";

/**
 * A MATEMÁTICA é testada em `lib/academia/__tests__/onda-xmb`. Aqui o assunto é
 * o ciclo de vida do laço — o primeiro `requestAnimationFrame` contínuo do
 * repositório, onde antes `cancelAnimationFrame` não aparecia em lugar nenhum.
 */

/** Um contexto 2D falso: registra o que foi chamado, sem desenhar nada. */
function contextoFalso() {
  const ctx = {
    clearRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
    closePath: vi.fn(), fill: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    globalCompositeOperation: "source-over", fillStyle: "",
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  // jsdom não faz layout: sem isto o canvas tem 0×0 e o componente desiste.
  vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: 600, height: 120, top: 0, left: 0, right: 600, bottom: 120, x: 0, y: 0,
    toJSON: () => ({}),
  });
  return ctx;
}

afterEach(() => vi.restoreAllMocks());

describe("OndaXmb", () => {
  // O CASO DO JSDOM: sem node-canvas, `getContext` devolve null. Sem a guarda,
  // qualquer teste que renderize a trilha quebraria aqui dentro.
  it("sem contexto 2D, não quebra", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(() => render(<OndaXmb />)).not.toThrow();
    expect(screen.getByTestId("onda-xmb")).toBeInTheDocument();
  });

  it("canvas de tamanho zero não tenta desenhar", () => {
    const ctx = contextoFalso();
    vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0,
      toJSON: () => ({}),
    });
    render(<OndaXmb />);
    expect(ctx.fill).not.toHaveBeenCalled();
  });

  // `animar={false}` é o cartão que não é o atual: a imagem fica, o movimento
  // sai. Um quadro, e nenhum laço.
  it("sem animar, desenha uma vez e não abre laço", () => {
    const ctx = contextoFalso();
    const raf = vi.spyOn(window, "requestAnimationFrame");

    render(<OndaXmb animar={false} />);

    expect(ctx.fill).toHaveBeenCalled();
    expect(raf).not.toHaveBeenCalled();
  });

  it("animando, abre o laço", () => {
    contextoFalso();
    const raf = vi.spyOn(window, "requestAnimationFrame");
    render(<OndaXmb />);
    expect(raf).toHaveBeenCalled();
  });

  // A regressão que isto tranca: laço que sobrevive ao componente. Antes deste
  // arquivo, `cancelAnimationFrame` não era chamado em nenhum lugar do `src/`.
  it("desmontar cancela o laço", () => {
    contextoFalso();
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const { unmount } = render(<OndaXmb />);
    unmount();
    expect(cancel).toHaveBeenCalled();
  });

  it("desmontar solta os ouvintes e o observador", () => {
    contextoFalso();
    const desconectar = vi.fn();
    vi.stubGlobal("IntersectionObserver", class {
      observe = vi.fn();
      disconnect = desconectar;
      unobserve = vi.fn();
      takeRecords = vi.fn();
      root = null; rootMargin = ""; thresholds = [];
    });
    const off = vi.spyOn(document, "removeEventListener");

    const { unmount } = render(<OndaXmb />);
    unmount();

    expect(desconectar).toHaveBeenCalled();
    expect(off).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    vi.unstubAllGlobals();
  });

  it("movimento reduzido desenha um quadro e não abre laço", () => {
    const ctx = contextoFalso();
    vi.stubGlobal("matchMedia", vi.fn().mockImplementation((q: string) => ({
      matches: q.includes("prefers-reduced-motion"),
      media: q, onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    })));
    const raf = vi.spyOn(window, "requestAnimationFrame");

    render(<OndaXmb />);

    // A imagem fica; só o movimento sai.
    expect(ctx.fill).toHaveBeenCalled();
    expect(raf).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("desenha as seis fitas com composição aditiva", () => {
    const ctx = contextoFalso();
    render(<OndaXmb animar={false} />);
    // É o `lighter` que faz o brilho nascer onde as fitas se cruzam.
    expect(ctx.fill).toHaveBeenCalledTimes(6);
    expect(ctx.createLinearGradient).toHaveBeenCalledTimes(6);
  });
});

describe("reação ao mouse", () => {
  it("ouve o ponteiro na janela — o canvas é pointer-events-none", () => {
    contextoFalso();
    const on = vi.spyOn(window, "addEventListener");
    render(<OndaXmb />);
    expect(on).toHaveBeenCalledWith("pointermove", expect.any(Function), expect.anything());
  });

  // A regressão que isto tranca: ouvinte global que sobrevive ao componente.
  // Cada cartão aberto acrescentaria um, e eles se acumulariam navegando.
  it("desmontar solta o ponteiro", () => {
    contextoFalso();
    const off = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<OndaXmb />);
    unmount();
    expect(off).toHaveBeenCalledWith("pointermove", expect.any(Function));
  });

  it("sem animar, não ouve o ponteiro — não há o que distorcer", () => {
    contextoFalso();
    const on = vi.spyOn(window, "addEventListener");
    render(<OndaXmb animar={false} />);
    expect(on).not.toHaveBeenCalledWith("pointermove", expect.any(Function), expect.anything());
  });

  // No celular não há passar por cima, e reagir ao `pointermove` de um toque
  // faria a onda pular durante a rolagem.
  it("ignora ponteiro que não é mouse", () => {
    const ctx = contextoFalso();
    let ouvinte: ((e: PointerEvent) => void) | null = null;
    vi.spyOn(window, "addEventListener").mockImplementation((tipo, fn) => {
      if (tipo === "pointermove") ouvinte = fn as (e: PointerEvent) => void;
    });

    render(<OndaXmb />);
    expect(ouvinte).not.toBeNull();

    // Um toque não pode nem ser guardado: se fosse, o quadro seguinte já
    // desenharia a distorção.
    const antes = ctx.fill.mock.calls.length;
    ouvinte!({ pointerType: "touch", clientX: 10, clientY: 10 } as PointerEvent);
    expect(ctx.fill.mock.calls.length).toBe(antes);
  });
});
