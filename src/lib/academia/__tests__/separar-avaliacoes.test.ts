import { describe, expect, it } from "vitest";
import { separarAvaliacoes } from "@/lib/academia/separar-avaliacoes";
import type { Avaliacao } from "@/hooks/academia/useAcademiaAvaliacoes";

const MODULO = "mod-1";
const OUTRO = "mod-2";

function av(over: Partial<Avaliacao>): Avaliacao {
  return {
    id: Math.random().toString(36).slice(2),
    scope: "modulo",
    kind: "prova",
    modulo_id: MODULO,
    disciplina_id: null,
    aula_id: null,
    title: "Sem título",
    description: null,
    instructions: null,
    trigger_at_seconds: null,
    trigger_at_percent: null,
    blocks_video: true,
    require_correct: false,
    passing_score: 70,
    max_attempts: null,
    time_limit_seconds: null,
    shuffle_questions: false,
    show_feedback: "after_submit",
    is_published: true,
    sort_order: 0,
    ...over,
  };
}

describe("separarAvaliacoes", () => {
  // A regressão que motivou o arquivo: antes, "não é de aula" bastava para ser
  // tratada como prova — e a atividade de módulo aparecia travada até o fim das
  // aulas, corrigindo só no envio.
  it("atividade de módulo NÃO é lida como prova do módulo", () => {
    const atividade = av({ kind: "atividade", title: "Precificação" });
    const s = separarAvaliacoes([atividade]);

    expect(s.provaDoModulo(MODULO)).toBeNull();
    expect(s.atividadesDoModulo(MODULO)).toEqual([atividade]);
  });

  it("prova de módulo continua sendo prova", () => {
    const prova = av({ kind: "prova", title: "Prova do módulo" });
    const s = separarAvaliacoes([prova]);

    expect(s.provaDoModulo(MODULO)).toBe(prova);
    expect(s.atividadesDoModulo(MODULO)).toEqual([]);
  });

  it("as duas convivem no mesmo módulo sem se atrapalhar", () => {
    const prova = av({ kind: "prova", title: "Prova" });
    const atividade = av({ kind: "atividade", title: "Atividade" });
    const s = separarAvaliacoes([prova, atividade]);

    expect(s.provaDoModulo(MODULO)?.title).toBe("Prova");
    expect(s.atividadesDoModulo(MODULO).map((a) => a.title)).toEqual(["Atividade"]);
  });

  it("cada módulo só enxerga o que é seu", () => {
    const daqui = av({ kind: "atividade", modulo_id: MODULO, title: "Daqui" });
    const dali = av({ kind: "atividade", modulo_id: OUTRO, title: "Dali" });
    const s = separarAvaliacoes([daqui, dali]);

    expect(s.atividadesDoModulo(MODULO).map((a) => a.title)).toEqual(["Daqui"]);
    expect(s.atividadesDoModulo(OUTRO).map((a) => a.title)).toEqual(["Dali"]);
  });

  it("rascunho do admin não vaza para o aluno", () => {
    const s = separarAvaliacoes([
      av({ kind: "atividade", is_published: false, title: "Rascunho" }),
      av({ kind: "prova", is_published: false }),
      av({ scope: "trilha", modulo_id: null, is_published: false }),
    ]);

    expect(s.atividadesDoModulo(MODULO)).toEqual([]);
    expect(s.provaDoModulo(MODULO)).toBeNull();
    expect(s.provaDaTrilha).toBeNull();
  });

  it("as Perguntas da aula ficam de fora — elas abrem dentro do vídeo", () => {
    const s = separarAvaliacoes([
      av({ scope: "aula", kind: "exercicio", modulo_id: null, aula_id: "a1", trigger_at_percent: 50 }),
      av({ scope: "aula", kind: "atividade", modulo_id: null, aula_id: "a1", title: "Da aula" }),
    ]);

    expect(s.provaDoModulo(MODULO)).toBeNull();
    // A atividade DE AULA também não entra aqui: ela abre pela tela da aula,
    // com o vídeo reduzido, e não pela lista do módulo.
    expect(s.atividadesDoModulo(MODULO)).toEqual([]);
  });

  it("a prova da trilha é encontrada pelo escopo e pelo tipo", () => {
    const trilha = av({ scope: "trilha", kind: "prova", modulo_id: null, title: "Prova final" });
    const s = separarAvaliacoes([trilha]);
    expect(s.provaDaTrilha?.title).toBe("Prova final");
  });

  it("ordena as atividades por sort_order e desempata pelo título", () => {
    const s = separarAvaliacoes([
      av({ kind: "atividade", title: "Orçamentos", sort_order: 1 }),
      av({ kind: "atividade", title: "Indicadores", sort_order: 1 }),
      av({ kind: "atividade", title: "Gestão Financeira", sort_order: 0 }),
    ]);
    expect(s.atividadesDoModulo(MODULO).map((a) => a.title)).toEqual([
      "Gestão Financeira",
      "Indicadores",
      "Orçamentos",
    ]);
  });

  it("lista vazia ou indefinida não quebra", () => {
    for (const entrada of [undefined, []]) {
      const s = separarAvaliacoes(entrada);
      expect(s.provaDaTrilha).toBeNull();
      expect(s.provaDoModulo(MODULO)).toBeNull();
      expect(s.atividadesDoModulo(MODULO)).toEqual([]);
    }
  });
});

describe("prova da disciplina", () => {
  const DISCIPLINA = "disc-1";

  it("é encontrada pelo escopo, e não se confunde com a do módulo", () => {
    const doModulo = av({ scope: "modulo", kind: "prova", title: "Prova do módulo" });
    const daDisciplina = av({
      scope: "disciplina",
      kind: "prova",
      modulo_id: null,
      disciplina_id: DISCIPLINA,
      title: "Prova da disciplina",
    });
    const s = separarAvaliacoes([doModulo, daDisciplina]);

    expect(s.provaDaDisciplina(DISCIPLINA)?.title).toBe("Prova da disciplina");
    expect(s.provaDoModulo(MODULO)?.title).toBe("Prova do módulo");
    // A da disciplina não pode aparecer como prova de módulo nenhum: ela é o
    // portão entre disciplinas, e mostrá-la dentro de um módulo faria o aluno
    // achar que precisa dela para seguir para o módulo seguinte.
    expect(s.provaDoModulo(MODULO)?.scope).toBe("modulo");
  });

  it("cada disciplina só vê a prova dela", () => {
    const s = separarAvaliacoes([
      av({ scope: "disciplina", kind: "prova", modulo_id: null, disciplina_id: "d1", title: "P1" }),
      av({ scope: "disciplina", kind: "prova", modulo_id: null, disciplina_id: "d2", title: "P2" }),
    ]);
    expect(s.provaDaDisciplina("d1")?.title).toBe("P1");
    expect(s.provaDaDisciplina("d2")?.title).toBe("P2");
    expect(s.provaDaDisciplina("d3")).toBeNull();
  });

  it("rascunho de prova de disciplina não vaza", () => {
    const s = separarAvaliacoes([
      av({
        scope: "disciplina", kind: "prova", modulo_id: null,
        disciplina_id: DISCIPLINA, is_published: false,
      }),
    ]);
    expect(s.provaDaDisciplina(DISCIPLINA)).toBeNull();
  });
});

describe("contarPorAula", () => {
  const AULA = "aula-1";
  const OUTRA = "aula-2";

  const daAula = (over: Partial<Avaliacao>) =>
    av({ scope: "aula", modulo_id: null, aula_id: AULA, ...over });

  // É a contagem que o cartão da trilha anuncia antes do clique. Trocar os dois
  // números prometeria ao aluno uma coisa e entregaria outra.
  it("separa Perguntas de Atividades", () => {
    const s = separarAvaliacoes([
      daAula({ kind: "exercicio", trigger_at_percent: 50 }),
      daAula({ kind: "exercicio", trigger_at_percent: 80 }),
      daAula({ kind: "atividade", title: "Precificação" }),
    ]);

    expect(s.contarPorAula(AULA)).toEqual({ perguntas: 2, atividades: 1 });
  });

  it("cada aula só conta o que é dela", () => {
    const s = separarAvaliacoes([
      daAula({ kind: "atividade" }),
      av({ scope: "aula", modulo_id: null, aula_id: OUTRA, kind: "exercicio" }),
    ]);

    expect(s.contarPorAula(AULA)).toEqual({ perguntas: 0, atividades: 1 });
    expect(s.contarPorAula(OUTRA)).toEqual({ perguntas: 1, atividades: 0 });
  });

  it("aula sem nada devolve zeros, e não undefined", () => {
    const s = separarAvaliacoes([daAula({ kind: "atividade" })]);
    expect(s.contarPorAula("aula-que-nao-existe")).toEqual({ perguntas: 0, atividades: 0 });
  });

  // O pior defeito possível aqui: o cartão prometer uma atividade que o aluno
  // clica e não encontra, porque ela ainda é rascunho do admin.
  it("rascunho não entra na conta", () => {
    const s = separarAvaliacoes([
      daAula({ kind: "atividade", is_published: false }),
      daAula({ kind: "exercicio", is_published: false }),
      daAula({ kind: "atividade", is_published: true }),
    ]);

    expect(s.contarPorAula(AULA)).toEqual({ perguntas: 0, atividades: 1 });
  });

  // O que é de MÓDULO aparece na lista do módulo, não no cartão da aula.
  it("avaliação de módulo ou de disciplina não conta para aula nenhuma", () => {
    const s = separarAvaliacoes([
      av({ scope: "modulo", kind: "atividade" }),
      av({ scope: "modulo", kind: "prova" }),
      av({ scope: "disciplina", kind: "prova", modulo_id: null, disciplina_id: "d1" }),
    ]);

    expect(s.contarPorAula(AULA)).toEqual({ perguntas: 0, atividades: 0 });
  });

  it("lista vazia não quebra", () => {
    expect(separarAvaliacoes(undefined).contarPorAula(AULA)).toEqual({
      perguntas: 0,
      atividades: 0,
    });
  });
});
