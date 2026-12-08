import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import {
  TEMPOS,
  TransicaoAcademiaProvider,
  HALO_DO_SIMBOLO,
  LARGURA_MAXIMA_SIMBOLO,
  QUANTAS_FOLHAS,
  bordaDireitaNaSaida,
  faixaSobOSimbolo,
  useTransicaoAcademia,
} from "@/components/academia/TransicaoAcademia";

/**
 * O que estes testes protegem: a ação (o `navigate`) tem que rodar com a tela
 * COBERTA, uma vez só. Se ela escapar para antes, o aluno vê o corte seco que a
 * transição existe para esconder; se rodar duas vezes, um clique duplo vira
 * duas navegações.
 */

const FOLHAS = TEMPOS.folhas;
/** Um quadro a 60Hz — o relógio falso do vitest usa esse passo no rAF. */
const QUADRO = 16;
const TOTAL = FOLHAS.entrada + FOLHAS.cobertura + FOLHAS.saida;

function Botao({ acao }: { acao: () => void }) {
  const { atravessar } = useTransicaoAcademia();
  return (
    <button type="button" onClick={() => atravessar(acao)}>
      abrir
    </button>
  );
}

function montar(acao: () => void) {
  return render(
    <TransicaoAcademiaProvider>
      <Botao acao={acao} />
    </TransicaoAcademiaProvider>,
  );
}

/** Clicar e avançar o relógio precisam dos dois dentro de `act`. */
function avancar(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function clicar() {
  act(() => {
    screen.getByRole("button", { name: "abrir" }).click();
  });
}

describe("travessia da Academia", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("segura a ação até a tela estar coberta", () => {
    const acao = vi.fn();
    montar(acao);
    clicar();

    // Durante a entrada das folhas a tela ainda está sendo coberta — trocar de
    // conteúdo aqui apareceria pelos vãos.
    avancar(FOLHAS.entrada - 1);
    expect(acao).not.toHaveBeenCalled();

    // Passada a entrada, a ação ainda espera DOIS quadros: ela roda só depois
    // que o estado coberto foi pintado, senão o commit do React carrega a ação
    // junto e a transição do símbolo não chega a começar antes de a thread
    // travar. Ver o comentário em `atravessar`.
    avancar(1);
    expect(acao).not.toHaveBeenCalled();

    avancar(QUADRO * 2);
    expect(acao).toHaveBeenCalledTimes(1);
  });

  // A espera por pintura não pode comer a fase coberta: se a ação escorregar
  // para depois de a tela descobrir, o aluno vê exatamente o corte que a
  // travessia existe para esconder.
  it("e roda com folga, bem antes de a tela descobrir", () => {
    const acao = vi.fn();
    montar(acao);
    clicar();

    avancar(FOLHAS.entrada + FOLHAS.cobertura);
    expect(acao).toHaveBeenCalledTimes(1);
  });

  it("roda a ação uma vez só até o fim da travessia", () => {
    const acao = vi.fn();
    montar(acao);
    clicar();
    avancar(TOTAL);

    expect(acao).toHaveBeenCalledTimes(1);
  });

  // Clique duplo num cartão de aula é o caso real: sem a guarda, os dois
  // cliques agendariam sequências e o app navegaria duas vezes.
  it("ignora um segundo clique com a travessia em curso", () => {
    const acao = vi.fn();
    montar(acao);

    clicar();
    avancar(50);
    clicar();
    avancar(TOTAL);

    expect(acao).toHaveBeenCalledTimes(1);
  });

  it("aceita uma nova travessia depois da anterior terminar", () => {
    const acao = vi.fn();
    montar(acao);

    clicar();
    avancar(TOTAL);
    clicar();
    avancar(TOTAL);

    expect(acao).toHaveBeenCalledTimes(2);
  });

  // Sem o cleanup dos timers, sair da Academia no meio da travessia chamaria
  // `navigate` depois do unmount.
  it("desmontar no meio não dispara a ação", () => {
    const acao = vi.fn();
    const { unmount } = montar(acao);

    clicar();
    avancar(FOLHAS.entrada - 50);
    unmount();
    avancar(TOTAL);

    expect(acao).not.toHaveBeenCalled();
  });

  it("a camada cobre a tela durante a travessia e some no fim", () => {
    montar(vi.fn());
    clicar();

    // A camada vai para o document.body por portal, então é lá que se procura.
    const camada = () => document.querySelector(".fixed.inset-0.z-\\[60\\]");
    expect(camada()).not.toBeNull();

    avancar(TOTAL);
    expect(camada()).toBeNull();
  });

  it("fora do provider a ação roda direto", () => {
    const acao = vi.fn();
    render(<Botao acao={acao} />);
    clicar();

    expect(acao).toHaveBeenCalledTimes(1);
  });
});

describe("o símbolo e a faixa atrás dele", () => {
  // O relato foi "a logo está descentralizada, mais perto do verde". O símbolo
  // estava certo — no centro exato da tela. A FAIXA é que estava torta: cada
  // folha só aparece do repouso dela até o repouso da seguinte, e essa janela
  // caía em [34, 58]vw, centro em 46. O símbolo, em 50, encostava no verde da
  // direita.
  it("a faixa atrás do símbolo é centrada na tela", () => {
    const f = faixaSobOSimbolo();
    expect((f.de + f.ate) / 2).toBe(50);
  });

  it("e é a folha clara — o símbolo é verde-escuro sobre cinza", () => {
    expect(faixaSobOSimbolo().clara).toBe(true);
  });

  // Antes o teto era 45vw: o símbolo ficava MAIOR que a faixa em tela estreita
  // e sangrava para o verde dos dois lados. Medido: 221px de faixa para 224px
  // de símbolo.
  it("o símbolo cabe dentro da faixa, com folga dos dois lados", () => {
    const f = faixaSobOSimbolo();
    expect(LARGURA_MAXIMA_SIMBOLO).toBeLessThan(f.ate - f.de);
  });

  // O halo deixa de ser indispensável agora que o símbolo cai sobre a faixa
  // clara — mas continua sendo a rede: se a geometria voltar a deslocar, ele é
  // o que impede o símbolo de sumir em silêncio.
  it("o halo segue existindo, e é drop-shadow", () => {
    expect(HALO_DO_SIMBOLO).toContain("drop-shadow");
    expect(HALO_DO_SIMBOLO).not.toContain("box-shadow");
  });
});

describe("a saída limpa a tela", () => {
  /**
   * A REGRESSÃO QUE ISTO TRANCA, e que aconteceu de verdade: a última folha
   * tinha 60vw de sangria, ficava com 112vw de largura e saía para os mesmos
   * -70vw das estreitas. A conta dava +42 — ela terminava a animação ainda
   * cobrindo quase metade da tela, ficava imóvel ali por 144ms e sumia de
   * estalo quando a camada desmontava.
   *
   * Erra CALADA: a animação roda inteira, no tempo certo, e mesmo assim sobra
   * tela coberta. Nenhum teste de fase pegaria.
   */
  it("nenhuma folha termina a saída ainda por cima da tela", () => {
    for (let i = 0; i < QUANTAS_FOLHAS; i++) {
      expect(bordaDireitaNaSaida(i)).toBeLessThanOrEqual(0);
    }
  });

  // Sair "na conta exata" é tão frágil quanto não sair: um arredondamento de
  // subpixel, ou a inclinação de 8° empurrando o canto, e a folha reaparece.
  it("e sai com folga, não raspando", () => {
    for (let i = 0; i < QUANTAS_FOLHAS; i++) {
      expect(bordaDireitaNaSaida(i)).toBeLessThanOrEqual(-10);
    }
  });
});
