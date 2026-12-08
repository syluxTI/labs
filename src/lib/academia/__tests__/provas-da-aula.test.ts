import { describe, expect, it } from "vitest";
import { provasDaAula, type DisciplinaDaTrilha } from "@/lib/academia/provas-da-aula";
import { separarAvaliacoes } from "@/lib/academia/separar-avaliacoes";
import type { Avaliacao } from "@/hooks/academia/useAcademiaAvaliacoes";

function av(over: Partial<Avaliacao>): Avaliacao {
  return {
    id: Math.random().toString(36).slice(2),
    scope: "modulo",
    kind: "prova",
    modulo_id: null,
    disciplina_id: null,
    aula_id: null,
    title: "Sem título",
    description: null,
    instructions: null,
    trigger_at_seconds: null,
    trigger_at_percent: null,
    blocks_video: true,
    require_correct: false,
    passing_score: 60,
    max_attempts: null,
    time_limit_seconds: null,
    shuffle_questions: false,
    show_feedback: "after_submit",
    is_published: true,
    sort_order: 0,
    ...over,
  };
}

/** D1 (M1: a1,a2 | M2: a3) + D2 (M3: a4). */
const DISCIPLINAS: DisciplinaDaTrilha[] = [
  {
    id: "d1",
    title: "Finanças",
    modulos: [
      { id: "m1", title: "Fluxo de caixa", aulas: [{ id: "a1" }, { id: "a2" }] },
      { id: "m2", title: "Precificação", aulas: [{ id: "a3" }] },
    ],
  },
  {
    id: "d2",
    title: "Pessoas",
    modulos: [{ id: "m3", title: "Contratação", aulas: [{ id: "a4" }] }],
  },
];

const PROVA_M1 = av({ scope: "modulo", modulo_id: "m1", title: "Prova de fluxo de caixa" });
const PROVA_M2 = av({ scope: "modulo", modulo_id: "m2", title: "Prova de precificação" });
const PROVA_D1 = av({ scope: "disciplina", disciplina_id: "d1", title: "Prova de Finanças" });
const PROVA_TRILHA = av({ scope: "trilha", title: "Prova final" });

function chamar(
  aulaId: string,
  avaliacoes: Avaliacao[],
  concluidas: string[],
  vencidos: string[] = [],
) {
  return provasDaAula({
    aulaId,
    disciplinas: DISCIPLINAS,
    separadas: separarAvaliacoes(avaliacoes),
    concluidas: new Set(concluidas),
    moduloVencido: (id) => vencidos.includes(id),
  });
}

describe("provasDaAula", () => {
  it("não mostra a prova do módulo numa aula do meio", () => {
    // a1 é a primeira de m1: a prova fecha o módulo, não cada aula dele.
    expect(chamar("a1", [PROVA_M1], ["a1"])).toEqual([]);
  });

  it("mostra a prova do módulo na última aula dele", () => {
    const [prova] = chamar("a2", [PROVA_M1], ["a1", "a2"]);
    expect(prova.avaliacao.id).toBe(PROVA_M1.id);
    expect(prova.escopo).toBe("modulo");
    expect(prova.contexto).toBe("Fluxo de caixa");
    expect(prova.liberada).toBe(true);
  });

  it("aparece trancada enquanto faltar concluir a própria aula", () => {
    // O caso que motivou o cartão: o aluno está NA última aula, ainda não
    // clicou em concluir, e precisa saber que a prova vem depois disso.
    const [prova] = chamar("a2", [PROVA_M1], ["a1"]);
    expect(prova.liberada).toBe(false);
    expect(prova.pendencia).toBe("Conclua esta aula para liberar a prova.");
  });

  it("a prova da disciplina só entra no último módulo dela", () => {
    // a2 fecha m1, mas a disciplina ainda tem m2 pela frente.
    expect(chamar("a2", [PROVA_M1, PROVA_D1], ["a1", "a2"]).map((p) => p.escopo)).toEqual([
      "modulo",
    ]);
    // a3 fecha m2, que é o último módulo de d1: as duas provas aparecem.
    expect(
      chamar("a3", [PROVA_M2, PROVA_D1], ["a1", "a2", "a3"], ["m1"]).map((p) => p.escopo),
    ).toEqual(["modulo", "disciplina"]);
  });

  it("a prova da disciplina fica trancada até este módulo vencer — prova dele inclusive", () => {
    // m2 tem prova e ela ainda não foi aprovada, então m2 não está vencido.
    const [, disciplina] = chamar("a3", [PROVA_M2, PROVA_D1], ["a1", "a2", "a3"], ["m1"]);
    expect(disciplina.liberada).toBe(false);
    expect(disciplina.pendencia).toContain("prova dele inclusive");
  });

  it("a prova final da trilha só entra na última aula da última disciplina", () => {
    expect(chamar("a3", [PROVA_TRILHA], ["a1", "a2", "a3"]).map((p) => p.escopo)).toEqual([]);
    const [trilha] = chamar("a4", [PROVA_TRILHA], ["a1", "a2", "a3", "a4"]);
    expect(trilha.escopo).toBe("trilha");
    expect(trilha.liberada).toBe(true);
  });

  it("prova em rascunho não aparece para o aluno", () => {
    const rascunho = av({ scope: "modulo", modulo_id: "m1", is_published: false });
    expect(chamar("a2", [rascunho], ["a1", "a2"])).toEqual([]);
  });

  it("atividade de módulo não é confundida com prova", () => {
    const atividade = av({ scope: "modulo", modulo_id: "m1", kind: "atividade" });
    expect(chamar("a2", [atividade], ["a1", "a2"])).toEqual([]);
  });

  it("aula fora da árvore não devolve nada", () => {
    expect(chamar("inexistente", [PROVA_M1], [])).toEqual([]);
  });
});
