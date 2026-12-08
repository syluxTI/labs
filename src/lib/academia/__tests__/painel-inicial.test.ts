import { describe, expect, it } from "vitest";
import { localizarAula, paineisIniciais } from "@/lib/academia/painel-inicial";

const ARVORE = [
  {
    id: "d1",
    modulos: [
      { id: "m1", aulas: [{ id: "a1" }, { id: "a2" }] },
      { id: "m2", aulas: [{ id: "a3" }] },
    ],
  },
  {
    id: "d2",
    modulos: [{ id: "m3", aulas: [{ id: "a4" }] }],
  },
];

const tudoLiberado = () => true;

describe("localizarAula", () => {
  it("acha a aula em qualquer nível da árvore", () => {
    expect(localizarAula(ARVORE, "a1")).toEqual({ disciplina: "d1", modulo: "m1" });
    expect(localizarAula(ARVORE, "a3")).toEqual({ disciplina: "d1", modulo: "m2" });
    expect(localizarAula(ARVORE, "a4")).toEqual({ disciplina: "d2", modulo: "m3" });
  });

  it("devolve null para aula que não existe, sem quebrar", () => {
    expect(localizarAula(ARVORE, "inexistente")).toBeNull();
    expect(localizarAula(ARVORE, null)).toBeNull();
    expect(localizarAula(undefined, "a1")).toBeNull();
  });
});

describe("paineisIniciais", () => {
  // O ponto do recurso: entrar e já ver onde parou, sem caçar.
  it("abre exatamente o caminho até a aula atual", () => {
    const p = paineisIniciais(ARVORE, "a3", tudoLiberado);
    expect([...p.disciplinas]).toEqual(["d1"]);
    expect([...p.modulos]).toEqual(["m2"]);
  });

  // E nada além dele: abrir tudo devolveria a parede de texto que os painéis
  // vieram resolver.
  it("não abre as outras disciplinas nem os outros módulos", () => {
    const p = paineisIniciais(ARVORE, "a4", tudoLiberado);
    expect(p.disciplinas.has("d1")).toBe(false);
    expect(p.modulos.has("m1")).toBe(false);
    expect(p.modulos.has("m2")).toBe(false);
  });

  it("sem aula em curso, abre a primeira disciplina liberada e o primeiro módulo", () => {
    const p = paineisIniciais(ARVORE, null, tudoLiberado);
    expect([...p.disciplinas]).toEqual(["d1"]);
    expect([...p.modulos]).toEqual(["m1"]);
  });

  // Abrir uma disciplina trancada mostraria conteúdo que o aluno não pode
  // acessar — e a promessa do cadeado é justamente essa.
  it("pula disciplina trancada ao escolher a primeira", () => {
    const p = paineisIniciais(ARVORE, null, (id) => id === "d2");
    expect([...p.disciplinas]).toEqual(["d2"]);
    expect([...p.modulos]).toEqual(["m3"]);
  });

  it("nada liberado, nada aberto", () => {
    const p = paineisIniciais(ARVORE, null, () => false);
    expect(p.disciplinas.size).toBe(0);
    expect(p.modulos.size).toBe(0);
  });

  it("árvore vazia não quebra", () => {
    const p = paineisIniciais([], null, tudoLiberado);
    expect(p.disciplinas.size).toBe(0);
    expect(p.modulos.size).toBe(0);
  });

  // A aula atual manda mesmo quando está numa disciplina que não é a primeira.
  it("a aula atual vence a regra da primeira disciplina", () => {
    const p = paineisIniciais(ARVORE, "a4", tudoLiberado);
    expect([...p.disciplinas]).toEqual(["d2"]);
  });
});
