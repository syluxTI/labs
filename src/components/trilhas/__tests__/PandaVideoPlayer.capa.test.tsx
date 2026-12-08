import { describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { PandaVideoPlayer } from "@/components/trilhas/PandaVideoPlayer";

/**
 * Quando a capa some.
 *
 * O DEFEITO QUE ISTO TRANCA, relatado depois de a capa entrar: ela aparecia por
 * alguns segundos e sumia sozinha, sem ninguém dar play. A condição era
 * `currentTime > 0`, e ela é verdadeira em duas situações comuníssimas em que
 * o vídeo está PARADO — o player manda `panda_allData` periodicamente mesmo
 * pausado, e uma aula já começada abre na posição salva.
 */

const CAPA = "https://exemplo.test/capa.webp";
const URL_PLAYER = "https://player-vz-abc.tv.pandavideo.com.br/embed/?v=xyz";

/** Uma mensagem do player, no formato real capturado do Panda. */
function mandarDoPlayer(currentTime: number, duration?: number) {
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { message: "panda_allData", playerData: { currentTime, duration } },
      }),
    );
  });
}

const temCapa = () => !!document.querySelector("img[alt='']");

describe("a capa do player", () => {
  it("aparece quando há poster", () => {
    render(<PandaVideoPlayer url={URL_PLAYER} aulaId="a1" poster={CAPA} />);
    expect(temCapa()).toBe(true);
    expect(screen.getByRole("button")).toBeInTheDocument();
  });

  it("sem poster, nenhuma camada é criada", () => {
    render(<PandaVideoPlayer url={URL_PLAYER} aulaId="a1" />);
    expect(temCapa()).toBe(false);
  });

  // O RELATO, ao pé da letra: player parado mandando a posição salva.
  it("NÃO some com o player parado numa posição salva", () => {
    render(<PandaVideoPlayer url={URL_PLAYER} aulaId="a1" poster={CAPA} />);
    mandarDoPlayer(45.2, 600);
    mandarDoPlayer(45.2, 600);
    mandarDoPlayer(45.2, 600);
    expect(temCapa()).toBe(true);
  });

  it("NÃO some com jitter de arredondamento", () => {
    render(<PandaVideoPlayer url={URL_PLAYER} aulaId="a1" poster={CAPA} />);
    mandarDoPlayer(45.2, 600);
    mandarDoPlayer(45.31, 600);
    expect(temCapa()).toBe(true);
  });

  it("some quando o tempo REALMENTE anda", () => {
    render(<PandaVideoPlayer url={URL_PLAYER} aulaId="a1" poster={CAPA} />);
    mandarDoPlayer(45.2, 600);
    mandarDoPlayer(46.5, 600);
    expect(temCapa()).toBe(false);
  });

  // Vídeo do zero: a primeira mensagem não pode esconder nada, porque não há
  // com o que comparar ainda.
  it("a primeira mensagem sozinha nunca esconde", () => {
    render(<PandaVideoPlayer url={URL_PLAYER} aulaId="a1" poster={CAPA} />);
    mandarDoPlayer(0, 600);
    expect(temCapa()).toBe(true);
    mandarDoPlayer(1.4, 600);
    expect(temCapa()).toBe(false);
  });

  it("clicar no play esconde na hora", () => {
    render(<PandaVideoPlayer url={URL_PLAYER} aulaId="a1" poster={CAPA} />);
    act(() => screen.getByRole("button").click());
    expect(temCapa()).toBe(false);
  });

  // Trocar de aula remonta com outra `url`: a capa volta, e o tempo da aula
  // anterior não pode servir de referência para a próxima.
  it("trocar de aula traz a capa de volta", () => {
    const { rerender } = render(
      <PandaVideoPlayer url={URL_PLAYER} aulaId="a1" poster={CAPA} />,
    );
    mandarDoPlayer(10, 600);
    mandarDoPlayer(20, 600);
    expect(temCapa()).toBe(false);

    rerender(
      <PandaVideoPlayer
        url="https://player-vz-abc.tv.pandavideo.com.br/embed/?v=outra"
        aulaId="a2"
        poster={CAPA}
      />,
    );
    expect(temCapa()).toBe(true);
    // E a posição salva da aula NOVA também não pode escondê-la.
    mandarDoPlayer(300, 600);
    expect(temCapa()).toBe(true);
  });
});
