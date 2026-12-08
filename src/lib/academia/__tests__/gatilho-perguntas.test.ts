import { describe, expect, it } from "vitest";
import {
  perguntaCruzadaNoVideo,
  perguntasCruzadasNoVideo,
  perguntasEmOrdemDeVideo,
  proximaPerguntaAlcancada,
  questaoAlcancada,
  segundosDaQuestao,
} from "../gatilho-perguntas";

type Q = { id: string; trigger_at_seconds: number | null; order_index: number };

const q = (id: string, segundos: number | null, ordem = 0): Q => ({
  id,
  trigger_at_seconds: segundos,
  order_index: ordem,
});

/** Avaliação nova: o gatilho é só das questões. */
const SEM_LEGADO = { trigger_at_seconds: null, trigger_at_percent: null };

const vazio: ReadonlySet<string> = new Set();

describe("segundosDaQuestao", () => {
  it("usa a minutagem da questão", () => {
    expect(segundosDaQuestao(q("a", 120), SEM_LEGADO)).toBe(120);
  });

  it("cai no gatilho da avaliação quando a questão não tem o seu (legado)", () => {
    expect(
      segundosDaQuestao(q("a", null), { trigger_at_seconds: 300, trigger_at_percent: null }),
    ).toBe(300);
  });

  it("devolve null quando só existe referência em percentual", () => {
    expect(
      segundosDaQuestao(q("a", null), { trigger_at_seconds: null, trigger_at_percent: 50 }),
    ).toBeNull();
  });
});

describe("questaoAlcancada", () => {
  it("compara segundo com segundo, não com percentual", () => {
    const pos = { positionSeconds: 119, percent: 99 };
    expect(questaoAlcancada(q("a", 120), SEM_LEGADO, pos)).toBe(false);
    expect(questaoAlcancada(q("a", 120), SEM_LEGADO, { ...pos, positionSeconds: 120 })).toBe(true);
  });

  it("minutagem 0:00 abre no começo", () => {
    expect(questaoAlcancada(q("a", 0), SEM_LEGADO, { positionSeconds: 0, percent: 0 })).toBe(true);
  });

  it("legado em percentual continua valendo pelo percentual", () => {
    const av = { trigger_at_seconds: null, trigger_at_percent: 50 };
    expect(questaoAlcancada(q("a", null), av, { positionSeconds: 9999, percent: 49 })).toBe(false);
    expect(questaoAlcancada(q("a", null), av, { positionSeconds: 1, percent: 50 })).toBe(true);
  });

  it("sem minutagem e sem percentual, espera o fim do vídeo", () => {
    // O contrário — abrir aos 0% — jogaria a pergunta na cara do aluno antes de
    // a aula explicar qualquer coisa.
    expect(questaoAlcancada(q("a", null), SEM_LEGADO, { positionSeconds: 5, percent: 99 })).toBe(
      false,
    );
    expect(questaoAlcancada(q("a", null), SEM_LEGADO, { positionSeconds: 5, percent: 100 })).toBe(
      true,
    );
  });
});

describe("perguntasEmOrdemDeVideo", () => {
  it("ordena pelo ponto do vídeo, não pela ordem de cadastro", () => {
    const lista = [q("tarde", 300, 0), q("cedo", 120, 1)];
    expect(perguntasEmOrdemDeVideo(lista, SEM_LEGADO).map((x) => x.id)).toEqual([
      "cedo",
      "tarde",
    ]);
  });

  it("empate na minutagem desempata pela ordem de cadastro", () => {
    const lista = [q("b", 120, 2), q("a", 120, 1)];
    expect(perguntasEmOrdemDeVideo(lista, SEM_LEGADO).map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("as sem minutagem vão para o fim", () => {
    const lista = [q("sem", null, 0), q("com", 300, 1)];
    expect(perguntasEmOrdemDeVideo(lista, SEM_LEGADO).map((x) => x.id)).toEqual(["com", "sem"]);
  });
});

describe("perguntasCruzadasNoVideo", () => {
  const questoes = [q("p1", 120, 0), q("p2", 300, 1)];
  const em = (positionSeconds: number) => ({ positionSeconds, percent: 0 });

  it("devolve vazio quando o vídeo não andou", () => {
    expect(
      perguntasCruzadasNoVideo({ questoes, avaliacao: SEM_LEGADO, de: em(200), para: em(200) }),
    ).toEqual([]);
  });

  it("devolve vazio quando o vídeo andou para trás", () => {
    expect(
      perguntasCruzadasNoVideo({ questoes, avaliacao: SEM_LEGADO, de: em(400), para: em(100) }),
    ).toEqual([]);
  });

  it("pega o ponto atravessado no intervalo", () => {
    expect(
      perguntasCruzadasNoVideo({
        questoes,
        avaliacao: SEM_LEGADO,
        de: em(119),
        para: em(121),
      }).map((x) => x.id),
    ).toEqual(["p1"]);
  });

  // O motivo de existir no plural: um seek grande atravessa mais de um ponto
  // entre duas leituras, e ficar só com o primeiro perderia o resto.
  it("pega TODOS os pontos atravessados de uma vez, em ordem de vídeo", () => {
    expect(
      perguntasCruzadasNoVideo({
        questoes,
        avaliacao: SEM_LEGADO,
        de: em(0),
        para: em(600),
      }).map((x) => x.id),
    ).toEqual(["p1", "p2"]);
  });

  it("ignora questão sem minutagem em segundos", () => {
    expect(
      perguntasCruzadasNoVideo({
        questoes: [q("legado", null, 0)],
        avaliacao: { trigger_at_seconds: null, trigger_at_percent: 50 },
        de: em(0),
        para: em(9999),
      }),
    ).toEqual([]);
  });
});

describe("proximaPerguntaAlcancada", () => {
  const questoes = [q("p1", 120, 0), q("p2", 300, 1)];

  // O DEFEITO QUE ISTO TRANCA: o player reabria a aula na posição salva, e o
  // portão antigo (`>=` sobre a posição) abria a pergunta dos 2:00 assim que a
  // tela montava aos 6min — antes de o vídeo aparecer. Sem cruzamento
  // registrado nesta sessão, nada abre.
  it("não abre nada quando o vídeo não cruzou ponto nenhum", () => {
    expect(
      proximaPerguntaAlcancada({
        questoes,
        avaliacao: SEM_LEGADO,
        alcancadas: vazio,
        resolvidas: vazio,
        adiadas: vazio,
      }),
    ).toBeNull();
  });

  it("abre a pergunta cujo ponto foi cruzado", () => {
    expect(
      proximaPerguntaAlcancada({
        questoes,
        avaliacao: SEM_LEGADO,
        alcancadas: new Set(["p1"]),
        resolvidas: vazio,
        adiadas: vazio,
      })?.id,
    ).toBe("p1");
  });

  it("com dois pontos cruzados, cobra o do vídeo primeiro", () => {
    expect(
      proximaPerguntaAlcancada({
        questoes,
        avaliacao: SEM_LEGADO,
        alcancadas: new Set(["p2", "p1"]),
        resolvidas: vazio,
        adiadas: vazio,
      })?.id,
    ).toBe("p1");
  });

  it("resolvida não volta a abrir", () => {
    expect(
      proximaPerguntaAlcancada({
        questoes,
        avaliacao: SEM_LEGADO,
        alcancadas: new Set(["p1"]),
        resolvidas: new Set(["p1"]),
        adiadas: vazio,
      }),
    ).toBeNull();
  });

  it("adiar uma NÃO cala as outras", () => {
    expect(
      proximaPerguntaAlcancada({
        questoes,
        avaliacao: SEM_LEGADO,
        alcancadas: new Set(["p1", "p2"]),
        resolvidas: vazio,
        adiadas: new Set(["p1"]),
      })?.id,
    ).toBe("p2");
  });

  it("tudo resolvido não abre mais nada", () => {
    expect(
      proximaPerguntaAlcancada({
        questoes,
        avaliacao: SEM_LEGADO,
        alcancadas: new Set(["p1", "p2"]),
        resolvidas: new Set(["p1", "p2"]),
        adiadas: vazio,
      }),
    ).toBeNull();
  });
});

describe("perguntaCruzadaNoVideo", () => {
  // p1 aos 2:00, p2 aos 5:00 — as mesmas do portão.
  const questoes = [q("p1", 120, 0), q("p2", 300, 1)];
  const em = (s: number) => ({ positionSeconds: s, percent: 0 });

  it("abre a pergunta quando o vídeo passa pelo ponto dela", () => {
    expect(
      perguntaCruzadaNoVideo({
        questoes,
        avaliacao: SEM_LEGADO,
        de: em(118),
        para: em(121),
        adiadas: vazio,
      })?.id,
    ).toBe("p1");
  });

  it("NÃO reabre enquanto o vídeo segue depois do ponto", () => {
    // É a diferença para `proximaPerguntaDoVideo`, que aqui devolveria p1 para
    // sempre. Sem isto a pergunta já respondida voltaria a cada quadro.
    expect(
      perguntaCruzadaNoVideo({
        questoes,
        avaliacao: SEM_LEGADO,
        de: em(121),
        para: em(122),
        adiadas: vazio,
      }),
    ).toBeNull();
  });

  it("o mesmo ponto dispara DE NOVO depois de voltar o vídeo", () => {
    // O pedido em uma linha: voltar e passar outra vez traz a pergunta outra
    // vez, quantas vezes o aluno quiser.
    const primeira = perguntaCruzadaNoVideo({
      questoes,
      avaliacao: SEM_LEGADO,
      de: em(119),
      para: em(121),
      adiadas: vazio,
    });
    const depoisDeVoltar = perguntaCruzadaNoVideo({
      questoes,
      avaliacao: SEM_LEGADO,
      de: em(60),
      para: em(121),
      adiadas: vazio,
    });
    expect(primeira?.id).toBe("p1");
    expect(depoisDeVoltar?.id).toBe("p1");
  });

  it("arrastar a barra para trás não abre nada", () => {
    // Atravessa o ponto tanto quanto assistir, mas no sentido em que o aluno
    // ainda não reviu o trecho: perguntar ali é cobrar o que ele pediu para
    // rever. A pergunta volta quando ele chegar de novo, assistindo.
    expect(
      perguntaCruzadaNoVideo({
        questoes,
        avaliacao: SEM_LEGADO,
        de: em(280),
        para: em(60),
        adiadas: vazio,
      }),
    ).toBeNull();
  });

  it("o quadro que cai exatamente no segundo do gatilho conta", () => {
    expect(
      perguntaCruzadaNoVideo({
        questoes,
        avaliacao: SEM_LEGADO,
        de: em(119),
        para: em(120),
        adiadas: vazio,
      })?.id,
    ).toBe("p1");
  });

  it("parado em cima do ponto não dispara de novo", () => {
    // Player parado repete o mesmo tempo. Com o intervalo fechado embaixo, a
    // pergunta reabriria sozinha a cada mensagem.
    expect(
      perguntaCruzadaNoVideo({
        questoes,
        avaliacao: SEM_LEGADO,
        de: em(120),
        para: em(120),
        adiadas: vazio,
      }),
    ).toBeNull();
  });

  it("um salto que cobre duas perguntas abre a PRIMEIRA na ordem do vídeo", () => {
    expect(
      perguntaCruzadaNoVideo({
        questoes,
        avaliacao: SEM_LEGADO,
        de: em(60),
        para: em(400),
        adiadas: vazio,
      })?.id,
    ).toBe("p1");
  });

  it("respeita o adiamento", () => {
    expect(
      perguntaCruzadaNoVideo({
        questoes,
        avaliacao: SEM_LEGADO,
        de: em(60),
        para: em(400),
        adiadas: new Set(["p1"]),
      })?.id,
    ).toBe("p2");
  });

  it("questão sem minutagem em segundos não tem ponto para cruzar", () => {
    // Legado em percentual: o gatilho dela é "no fim", e o fim não se
    // revisita.
    expect(
      perguntaCruzadaNoVideo({
        questoes: [q("legado", null, 0)],
        avaliacao: { trigger_at_seconds: null, trigger_at_percent: 50 },
        de: em(0),
        para: em(9999),
        adiadas: vazio,
      }),
    ).toBeNull();
  });
});
