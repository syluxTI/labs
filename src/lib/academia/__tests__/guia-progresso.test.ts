import { describe, expect, it } from "vitest";
import {
  disciplinaEmCurso,
  distribuir,
  emLinhas,
  montarCaminho,
  quantosCabem,
} from "@/lib/academia/guia-progresso";

const aula = (id: string) => ({ id, title: `Aula ${id}` });
const ARVORE = [
  {
    id: "d1",
    title: "Financeiro",
    modulos: [
      { id: "m1", title: "Módulo 1", aulas: [aula("a1"), aula("a2")] },
      { id: "m2", title: "Módulo 2", aulas: [aula("a3")] },
    ],
  },
  {
    id: "d2",
    title: "Pessoas",
    modulos: [{ id: "m3", title: "Módulo 3", aulas: [aula("a4")] }],
  },
];

const tudoLiberado = () => true;

describe("disciplinaEmCurso", () => {
  it("é a dona da aula em curso, mesmo não sendo a primeira", () => {
    expect(disciplinaEmCurso(ARVORE, "a4", tudoLiberado)?.id).toBe("d2");
    expect(disciplinaEmCurso(ARVORE, "a3", tudoLiberado)?.id).toBe("d1");
  });

  // Curso recém-aberto e curso todo concluído chegam aqui iguais — a árvore não
  // distingue os dois, e a regra da primeira liberada serve para ambos.
  it("sem aula em curso, cai na primeira liberada", () => {
    expect(disciplinaEmCurso(ARVORE, null, tudoLiberado)?.id).toBe("d1");
  });

  it("pula disciplina trancada ao escolher a primeira", () => {
    expect(disciplinaEmCurso(ARVORE, null, (id) => id === "d2")?.id).toBe("d2");
  });

  // Apontar o guia para uma porta fechada seria pior que não desenhar nada.
  it("nada liberado, nenhuma disciplina", () => {
    expect(disciplinaEmCurso(ARVORE, null, () => false)).toBeNull();
  });

  it("aula que não está na árvore não inventa disciplina", () => {
    expect(disciplinaEmCurso(ARVORE, "fantasma", tudoLiberado)?.id).toBe("d1");
  });

  it("árvore vazia não quebra", () => {
    expect(disciplinaEmCurso([], null, tudoLiberado)).toBeNull();
    expect(disciplinaEmCurso(undefined, "a1", tudoLiberado)).toBeNull();
  });
});

describe("montarCaminho", () => {
  const base = {
    concluidas: new Set(["a1"]),
    aulaAtualId: "a2",
    aulaLiberada: (id: string) => id !== "a3",
    moduloVencido: () => false,
  };

  it("classifica cada nó pelo estado do aluno", () => {
    const [m1, m2] = montarCaminho(ARVORE[0], base);
    expect(m1.nos.map((n) => n.estado)).toEqual(["concluida", "atual"]);
    expect(m2.nos.map((n) => n.estado)).toEqual(["trancada"]);
  });

  // A ordem atravessa os módulos: é ela que escalona a animação de
  // preenchimento pelo caminho inteiro, e não por módulo.
  it("numera a ordem pela disciplina inteira", () => {
    const [m1, m2] = montarCaminho(ARVORE[0], base);
    expect([...m1.nos, ...m2.nos].map((n) => n.ordem)).toEqual([0, 1, 2]);
  });

  it("conta feitas e total por módulo, sem misturar", () => {
    const [m1, m2] = montarCaminho(ARVORE[0], base);
    expect({ feitas: m1.feitas, total: m1.total }).toEqual({ feitas: 1, total: 2 });
    expect({ feitas: m2.feitas, total: m2.total }).toEqual({ feitas: 0, total: 1 });
  });

  // O ponto mais delicado do arquivo: com todas as aulas feitas mas a prova
  // pendente, o servidor NÃO considera o módulo vencido. Marcar concluído aqui
  // prometeria um portão aberto que o servidor vai recusar.
  it("todas as aulas feitas NÃO concluem o módulo se a prova está pendente", () => {
    const [m1] = montarCaminho(ARVORE[0], {
      ...base,
      concluidas: new Set(["a1", "a2"]),
      aulaAtualId: null,
      moduloVencido: () => false,
    });
    expect(m1.feitas).toBe(2);
    expect(m1.total).toBe(2);
    expect(m1.concluido).toBe(false);
  });

  it("com o módulo vencido pelo servidor, está concluído", () => {
    const [m1] = montarCaminho(ARVORE[0], { ...base, moduloVencido: (id) => id === "m1" });
    expect(m1.concluido).toBe(true);
  });

  it("sem disciplina, caminho vazio", () => {
    expect(montarCaminho(null, base)).toEqual([]);
  });
});

describe("quantosCabem", () => {
  it("divide a largura pelo passo", () => {
    expect(quantosCabem(500, 100)).toBe(5);
    expect(quantosCabem(549, 100)).toBe(5);
  });

  // A largura chega ZERO no primeiro quadro, antes de o ResizeObserver medir.
  // Sem o piso, o fatiamento devolveria linhas vazias e a faixa abriria em
  // branco — justo quando o aluno acabou de clicar para vê-la.
  it("largura ainda não medida cai em um por linha", () => {
    expect(quantosCabem(0, 100)).toBe(1);
    expect(quantosCabem(-50, 100)).toBe(1);
    expect(quantosCabem(30, 100)).toBe(1);
  });

  it("passo inválido não divide por zero", () => {
    expect(quantosCabem(500, 0)).toBe(1);
    expect(quantosCabem(500, -10)).toBe(1);
    expect(quantosCabem(NaN, 100)).toBe(1);
    expect(quantosCabem(500, NaN)).toBe(1);
  });
});

describe("emLinhas", () => {
  it("fatia na medida pedida", () => {
    expect(emLinhas([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 5)).toEqual([
      [1, 2, 3, 4, 5],
      [6, 7, 8, 9, 10],
      [11, 12],
    ]);
  });

  it("cabendo tudo, uma linha só", () => {
    expect(emLinhas([1, 2, 3], 10)).toEqual([[1, 2, 3]]);
  });

  // Laço infinito mora aqui: com passo 0 o índice nunca avança.
  it("porLinha inválido não trava o laço", () => {
    expect(emLinhas([1, 2], 0)).toEqual([[1], [2]]);
    expect(emLinhas([1, 2], -3)).toEqual([[1], [2]]);
    expect(emLinhas([1, 2], NaN)).toEqual([[1], [2]]);
  });

  it("lista vazia devolve nenhuma linha", () => {
    expect(emLinhas([], 5)).toEqual([]);
  });
});

describe("distribuir", () => {
  // O defeito que isto corrige foi medido no navegador: num container de 728px
  // cabiam 13 por linha, e 15 nós viravam 13 + 2 — uma linha cheia e duas
  // bolinhas soltas na ponta. Numa linha invertida elas ainda apareciam
  // encostadas na borda direita, como se o caminho tivesse tropeçado.
  it("equilibra em vez de deixar um toco no fim", () => {
    expect(distribuir(15, 13)).toBe(8);
    expect(emLinhas([...Array(15).keys()], distribuir(15, 13)).map((l) => l.length)).toEqual([8, 7]);
  });

  it("cabendo tudo numa linha, não quebra nada", () => {
    expect(emLinhas([...Array(6).keys()], distribuir(6, 13)).map((l) => l.length)).toEqual([6]);
  });

  it("divisão exata continua exata", () => {
    expect(emLinhas([...Array(15).keys()], distribuir(15, 5)).map((l) => l.length)).toEqual([5, 5, 5]);
  });

  it("um por linha na largura mínima", () => {
    expect(distribuir(4, 1)).toBe(1);
    expect(distribuir(4, 0)).toBe(1);
  });
});
