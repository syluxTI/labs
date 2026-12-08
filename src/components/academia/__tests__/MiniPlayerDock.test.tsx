import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MiniPlayerDock } from "@/components/academia/MiniPlayerDock";
import { lerJanela } from "@/lib/academia/janela-flutuante";

/**
 * A GEOMETRIA já é testada em `lib/academia/__tests__/janela-flutuante`. Aqui o
 * assunto é a FIAÇÃO: o gesto chega no estado, o estado vira `style`, e o botão
 * dentro da área de arraste continua sendo um botão.
 *
 * O que estes testes NÃO alcançam é a captura de ponteiro sobre o `<iframe>` —
 * jsdom não tem iframes de verdade nem hit-testing. Isso foi conferido no
 * Chrome: com um iframe real no meio do caminho, o arraste rastreou exato e o
 * iframe não recebeu evento nenhum.
 */

beforeAll(() => {
  // jsdom não implementa captura de ponteiro. Sem estes stubs o `pointerdown`
  // lança e o teste falha por um motivo que não é o do teste.
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();

  // E não implementa `PointerEvent`. Sem isto o testing-library cai para um
  // `Event` cru, que não tem `button` — e o componente, que só arrasta com o
  // botão esquerdo (`e.button !== 0`), desistia do gesto logo na entrada. O
  // teste falhava dizendo que a janela não se moveu, quando o que faltava era
  // o evento.
  if (typeof window.PointerEvent === "undefined") {
    class PointerEventFalso extends MouseEvent {
      pointerId: number;
      constructor(tipo: string, init: PointerEventInit = {}) {
        super(tipo, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    window.PointerEvent = PointerEventFalso as unknown as typeof PointerEvent;
  }
});

function montar(reduzido = true, props: { onFechar?: () => void } = {}) {
  const onExpandir = vi.fn();
  const r = render(
    <MiniPlayerDock reduzido={reduzido} onExpandir={onExpandir} titulo="Aula de teste" {...props}>
      <div data-testid="video" />
    </MiniPlayerDock>,
  );
  return { ...r, onExpandir };
}

/**
 * A caixa que POSICIONA — avó do vídeo, não a mãe.
 *
 * São duas: a de fora posiciona e hospeda as alças (sem recortar nada), a de
 * dentro recorta o vídeo nos cantos arredondados. Elas eram uma só, e é o que
 * fazia o clique na quina atravessar a janela: `border-radius` recorta o
 * hit-test junto com o pixel.
 */
const berco = () => screen.getByTestId("video").parentElement!.parentElement as HTMLElement;
const barra = () => screen.getByText("Aula de teste").parentElement as HTMLElement;
const alca = (dir: string) => berco().querySelector(`[data-direcao="${dir}"]`) as HTMLElement;

function arrastar(alvo: HTMLElement, de: [number, number], ate: [number, number]) {
  act(() => {
    fireEvent.pointerDown(alvo, { button: 0, pointerId: 1, clientX: de[0], clientY: de[1] });
    // Os listeners de movimento são NATIVOS, presos ao alvo capturado — por
    // isso o evento vai direto nele, e não pelo `fireEvent` do React.
    alvo.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: ate[0], clientY: ate[1] }),
    );
    alvo.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
  });
}

describe("MiniPlayerDock flutuante", () => {
  beforeEach(() => {
    window.innerWidth = 1280;
    window.innerHeight = 800;
  });
  afterEach(() => localStorage.clear());

  it("em fluxo na página não posiciona nada", () => {
    montar(false);
    expect(berco().style.left).toBe("");
    expect(berco().className).toContain("relative");
  });

  it("reduzido, nasce posicionado e com largura própria", () => {
    montar();
    expect(berco().style.left).not.toBe("");
    expect(parseFloat(berco().style.width)).toBeGreaterThan(0);
  });

  it("arrastar a barra move a janela", () => {
    montar();
    const x = parseFloat(berco().style.left);
    const y = parseFloat(berco().style.top);

    arrastar(barra(), [900, 700], [700, 500]);

    expect(parseFloat(berco().style.left)).toBe(x - 200);
    expect(parseFloat(berco().style.top)).toBe(y - 200);
  });

  it("a posição sobrevive ao fim do gesto, gravada", () => {
    montar();
    arrastar(barra(), [900, 700], [800, 600]);

    const guardada = lerJanela();
    expect(guardada).not.toBeNull();
    expect(guardada!.x).toBe(parseFloat(berco().style.left));
  });

  it("reabre onde o aluno deixou", () => {
    const primeira = montar();
    arrastar(barra(), [900, 700], [500, 400]);
    const x = parseFloat(berco().style.left);
    primeira.unmount();

    montar();
    expect(parseFloat(berco().style.left)).toBe(x);
  });

  it("arrastar a borda direita alarga", () => {
    montar();
    const antes = parseFloat(berco().style.width);
    arrastar(alca("e"), [1000, 600], [1080, 600]);
    expect(parseFloat(berco().style.width)).toBe(antes + 80);
  });

  // A ancoragem é o que se sente: sem ela a janela foge sob o cursor.
  it("arrastar a borda esquerda alarga sem mover a borda direita", () => {
    montar();
    const direitaAntes = parseFloat(berco().style.left) + parseFloat(berco().style.width);

    arrastar(alca("o"), [900, 600], [840, 600]);

    expect(parseFloat(berco().style.left) + parseFloat(berco().style.width)).toBe(direitaAntes);
    expect(parseFloat(berco().style.width)).toBeGreaterThan(0);
  });

  // O botão de expandir mora DENTRO da área de arraste. Sem parar a propagação
  // do `pointerdown`, apertá-lo começaria um arraste e o clique se perderia.
  it("o botão de expandir continua clicável dentro da barra de arraste", () => {
    const { onExpandir } = montar();
    const botao = screen.getByLabelText("Voltar o vídeo ao tamanho normal");

    const x = parseFloat(berco().style.left);
    fireEvent.pointerDown(botao, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.click(botao);

    expect(onExpandir).toHaveBeenCalledTimes(1);
    expect(parseFloat(berco().style.left)).toBe(x);
  });

  // Botão direito não arrasta: o menu de contexto abriria com a janela grudada
  // no cursor.
  it("só o botão esquerdo arrasta", () => {
    montar();
    const x = parseFloat(berco().style.left);

    act(() => {
      fireEvent.pointerDown(barra(), { button: 2, pointerId: 1, clientX: 900, clientY: 700 });
      barra().dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 500, clientY: 500 }));
    });

    expect(parseFloat(berco().style.left)).toBe(x);
  });
});

describe("fechar o vídeo", () => {
  // Sem `onFechar` o X não existe: no modo normal o vídeo É a tela, e um X ali
  // deixaria a aula em branco.
  it("sem a prop, não há X", () => {
    montar();
    expect(screen.queryByLabelText("Fechar o vídeo")).not.toBeInTheDocument();
  });

  it("com a prop, o X aparece e avisa quem chamou", () => {
    const onFechar = vi.fn();
    montar(true, { onFechar });
    fireEvent.click(screen.getByLabelText("Fechar o vídeo"));
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  // O X mora dentro da área de arraste, como o botão de expandir: sem parar a
  // propagação, apertá-lo começaria um arraste e o clique se perderia.
  it("apertar o X não arrasta a janela", () => {
    const onFechar = vi.fn();
    montar(true, { onFechar });
    const x = parseFloat(berco().style.left);

    fireEvent.pointerDown(screen.getByLabelText("Fechar o vídeo"), {
      button: 0, pointerId: 1, clientX: 10, clientY: 10,
    });
    expect(parseFloat(berco().style.left)).toBe(x);
  });
});

describe("no celular o vídeo vira barra de rodapé", () => {
  // `src/test/setup.ts` devolve `matches: false` para tudo, então o padrão dos
  // testes acima é o desktop. Aqui a media query precisa valer.
  //
  // Ao contrário do `useReducedMotion` do framer, isto pode ficar no mesmo
  // arquivo: `useCelular` lê o `matchMedia` a cada montagem, sem guardar nada
  // em estado de módulo.
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("max-width"),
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

  // Medido num viewport de 375px: a janelinha de 304px ocupava 81% da largura
  // e cobria justamente a atividade que o aluno precisa responder.
  it("não posiciona janela flutuante — ocupa a largura toda", () => {
    montar();
    expect(berco().style.left).toBe("");
    expect(berco().style.width).toBe("");
    expect(berco().className).toContain("inset-x-0");
    expect(berco().className).toContain("bottom-0");
  });

  it("sem alças de redimensionar", () => {
    montar();
    expect(berco().querySelector("[data-direcao]")).toBeNull();
  });

  // Deslizar o dedo na barra tem que rolar a atividade, não arrastar o vídeo.
  it("a barra de título não arrasta", () => {
    montar();
    const antes = berco().className;
    arrastar(barra(), [200, 700], [100, 400]);
    expect(berco().style.left).toBe("");
    expect(berco().className).toBe(antes);
  });

  it("o botão de expandir continua funcionando", () => {
    const { onExpandir } = montar();
    fireEvent.click(screen.getByLabelText("Voltar o vídeo ao tamanho normal"));
    expect(onExpandir).toHaveBeenCalledTimes(1);
  });
});

describe("a quina é agarrável", () => {
  // A REGRESSÃO QUE ISTO TRANCA: quando a caixa que posiciona e a que recorta
  // eram a mesma, as alças ficavam dentro do `rounded-xl` — e `border-radius`
  // recorta o hit-test junto com o pixel. Medido no Chrome: a 3px da quina o
  // clique atravessava a janela e acertava a página atrás; só ~10px para
  // dentro é que pegava. A quina é justamente onde se mira para redimensionar.
  it("as alças ficam FORA da caixa que recorta", () => {
    montar();
    const recorte = screen.getByTestId("video").parentElement!;
    expect(recorte.className).toContain("overflow-hidden");
    // Nenhuma alça pode morar dentro do recorte.
    expect(recorte.querySelector("[data-direcao]")).toBeNull();
    // Todas moram na caixa de fora, que não recorta nada.
    expect(berco().querySelectorAll("[data-direcao]")).toHaveLength(8);
    expect(berco().className).not.toContain("overflow-hidden");
  });

  it("as alças sangram para fora da janela, cobrindo a quina", () => {
    montar();
    for (const dir of ["no", "ne", "so", "se"]) {
      const classe = berco().querySelector(`[data-direcao="${dir}"]`)!.className;
      // `-inset` negativo: sem isso a alça encosta na borda e o canto
      // arredondado come a área agarrável.
      expect(classe).toMatch(/-(top|bottom|left|right)-1/);
    }
  });
});
