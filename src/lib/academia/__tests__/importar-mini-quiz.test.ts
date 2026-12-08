import { describe, expect, it } from "vitest";
import { montarBlocosDoMiniQuiz } from "@/lib/academia/importar-mini-quiz";
import { miniQuizPilares } from "@/data/mini-quiz-perguntas";

describe("montarBlocosDoMiniQuiz", () => {
  it("traz os cinco pilares do mini quiz, na ordem", () => {
    const blocos = montarBlocosDoMiniQuiz();
    expect(blocos.map((b) => b.title)).toEqual(miniQuizPilares.map((p) => p.nome));
    expect(blocos.map((b) => b.order_index)).toEqual([0, 1, 2, 3, 4]);
  });

  it("não perde nem inventa pergunta", () => {
    const blocos = montarBlocosDoMiniQuiz();
    const total = blocos.reduce((n, b) => n + b.perguntas.length, 0);
    const original = miniQuizPilares.reduce((n, p) => n + p.perguntas.length, 0);
    expect(total).toBe(original);
    expect(total).toBe(50);
  });

  // `slug` é UNIQUE no banco: é ele que impede a segunda rodada de duplicar os
  // blocos. Repetido aqui, o INSERT falharia no meio da importação.
  it("os slugs são únicos", () => {
    const slugs = montarBlocosDoMiniQuiz().map((b) => b.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toContain("mini-quiz-vendas");
  });

  it("toda pergunta entra como escala — é o que o diagnóstico da Academia lê", () => {
    for (const bloco of montarBlocosDoMiniQuiz()) {
      for (const p of bloco.perguntas) {
        expect(p.input_type).toBe("escala");
        expect(p.text.trim().length).toBeGreaterThan(0);
      }
    }
  });

  // A ordem dentro do bloco tem UNIQUE (bloco_id, order_index) no banco.
  it("a ordem das perguntas não repete dentro do bloco", () => {
    for (const bloco of montarBlocosDoMiniQuiz()) {
      const ordens = bloco.perguntas.map((p) => p.order_index);
      expect(new Set(ordens).size).toBe(ordens.length);
      expect(ordens[0]).toBe(0);
    }
  });

  it("preserva o texto exato da pergunta, sem reescrever", () => {
    const [primeiro] = montarBlocosDoMiniQuiz();
    expect(primeiro.perguntas[0].text).toBe(miniQuizPilares[0].perguntas[0].texto);
  });
});
