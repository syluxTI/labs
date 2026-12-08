import { describe, expect, it } from "vitest";
import { descreverGatilho, gatilhoAlcancado } from "../gatilho-pergunta";

const porMinutagem = (s: number) => ({ trigger_at_seconds: s, trigger_at_percent: null });
const porPercentual = (p: number) => ({ trigger_at_seconds: null, trigger_at_percent: p });

describe("gatilhoAlcancado — por minutagem", () => {
  it("espera a posição em segundos, não a fração assistida", () => {
    // Um vídeo de 20min aos 50% está aos 10:00 — longe do 3:12 marcado? Não:
    // o que conta é o segundo, e 600 > 192.
    expect(gatilhoAlcancado(porMinutagem(192), { percent: 50, segundos: 600 })).toBe(true);
    // E o inverso: 80% de um vídeo de 2min são 96s — ainda antes do 3:12,
    // por mais adiantada que a barra de progresso pareça.
    expect(gatilhoAlcancado(porMinutagem(192), { percent: 80, segundos: 96 })).toBe(false);
  });

  it("não dispara antes do ponto", () => {
    expect(gatilhoAlcancado(porMinutagem(192), { percent: 10, segundos: 191 })).toBe(false);
  });

  it("dispara no segundo exato", () => {
    expect(gatilhoAlcancado(porMinutagem(192), { percent: 10, segundos: 192 })).toBe(true);
  });
});

describe("gatilhoAlcancado — por percentual", () => {
  it("compara com a fração assistida", () => {
    expect(gatilhoAlcancado(porPercentual(50), { percent: 49, segundos: 9999 })).toBe(false);
    expect(gatilhoAlcancado(porPercentual(50), { percent: 50, segundos: 1 })).toBe(true);
  });

  it("sem gatilho nenhum, o ponto é o fim do vídeo", () => {
    const semGatilho = { trigger_at_seconds: null, trigger_at_percent: null };
    expect(gatilhoAlcancado(semGatilho, { percent: 80, segundos: 500 })).toBe(false);
    expect(gatilhoAlcancado(semGatilho, { percent: 96, segundos: 600 })).toBe(true);
  });
});

describe("gatilhoAlcancado — a saída do fim do vídeo", () => {
  it("dispara a minutagem impossível antes de a aula poder concluir", () => {
    // "12:00" num vídeo de 9min: sem esta saída, a aula chegaria ao limiar de
    // conclusão sem nunca ter mostrado as Perguntas, e o aluno levaria o erro
    // seco de mark_aula_complete.
    expect(gatilhoAlcancado(porMinutagem(720), { percent: 95, segundos: 540 })).toBe(true);
  });

  it("não antecipa o gatilho antes do limiar", () => {
    expect(gatilhoAlcancado(porMinutagem(720), { percent: 94.9, segundos: 540 })).toBe(false);
  });
});

describe("descreverGatilho", () => {
  it("fala em minutagem quando o gatilho é em segundos", () => {
    expect(descreverGatilho(porMinutagem(192))).toBe("aos 3:12");
  });

  it("fala em porcentagem quando é o gatilho antigo", () => {
    expect(descreverGatilho(porPercentual(50))).toBe("aos 50% do vídeo");
  });

  it("diz o que acontece quando não há gatilho", () => {
    expect(
      descreverGatilho({ trigger_at_seconds: null, trigger_at_percent: null }),
    ).toBe("no fim do vídeo");
  });
});
