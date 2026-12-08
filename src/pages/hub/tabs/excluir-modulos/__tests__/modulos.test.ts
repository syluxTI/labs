// Aba Hub › Excluir módulos — camada de dados.
//
// O alvo aqui é o que dói se quebrar em silêncio:
//   1. a lista de atividades vem achatada (sem separar por bloco) e inclui as
//      atividades de Dia 2 dos eventos, que são embeds do Maestro;
//   2. essas atividades só contam para o evento se o cliente está inscrito nele
//      (as linhas são as MESMAS do produto Maestro do cliente);
//   3. "excluir o módulo todo" de um evento limpa as chaves do Maestro UMA A UMA
//      e NUNCA chama a RPC do Maestro com chave nula — isso apagaria o produto
//      Maestro inteiro do cliente.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { atlasProgram } from "@/data/atlas/program";
import { buildBlocoIndex } from "../../atividades/shared";
import {
  MODULOS,
  excluirAtividade,
  excluirModuloTodo,
  fetchCatalogo,
  fetchConteudoEmLote,
  type ModuloDef,
} from "../modulos";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Chamadas de RPC capturadas: [schema, fn, args]. */
const rpcCalls: Array<[string, string, any]> = [];
/** Linhas devolvidas por (schema, tabela) — cada teste ajusta o que precisa. */
let tabelas: Record<string, Record<string, unknown[]>> = {};
/** `true` quando a consulta ao Maestro deve filtrar por `.in(activity_key, …)`. */
let maestroIn: string[] | null = null;

/** Thenable que aceita qualquer encadeamento do postgrest-js usado no módulo. */
function query(schema: string, table: string) {
  const q: Record<string, unknown> = {
    select: () => q,
    eq: () => q,
    limit: () => q,
    order: () => q,
    in: (col: string, values: string[]) => {
      if (schema === "maestro" && col === "activity_key") maestroIn = values;
      return q;
    },
    then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
      Promise.resolve({ data: tabelas[schema]?.[table] ?? [], error: null }).then(res, rej),
  };
  return q;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => query("public", table),
    schema: (schema: string) => ({
      from: (table: string) => query(schema, table),
      rpc: (fn: string, args: unknown) => {
        rpcCalls.push([schema, fn, args]);
        return Promise.resolve({ data: 7, error: null });
      },
    }),
  },
}));

vi.mock("@/integrations/supabase/maestro-client", () => ({
  maestroClient: {
    from: (table: string) => query("maestro", table),
    rpc: (fn: string, args: unknown) => {
      rpcCalls.push(["maestro", fn, args]);
      return Promise.resolve({ data: 1, error: null });
    },
  },
}));

const FOCUS = MODULOS.find((m) => m.id === "focus") as ModuloDef;
const VANGUARD = MODULOS.find((m) => m.id === "vanguard") as ModuloDef;
const MAESTRO = MODULOS.find((m) => m.id === "maestro") as ModuloDef;

/** Chaves de Dia 2 do Atlas, derivadas do programa real (como a tela faz). */
const CHAVES_DIA2 = [...buildBlocoIndex(atlasProgram as any).entries()]
  .filter(([, ref]) => ref.day === 2)
  .map(([k]) => k);

beforeEach(() => {
  rpcCalls.length = 0;
  maestroIn = null;
  tabelas = {};
});

describe("catálogo de atividades", () => {
  it("Focus: lista as atividades próprias e as de Dia 2 do Maestro numa lista só", async () => {
    tabelas = {
      atlas: {
        activity_definitions: [
          { activity_key: "atlas-b", title: "Segunda", day: 1, bloco_id: 2, order_in_block: 1 },
          { activity_key: "atlas-a", title: "Primeira", day: 1, bloco_id: 1, order_in_block: 1 },
        ],
      },
    };

    const catalogo = await fetchCatalogo(FOCUS);

    // Ordem do programa (dia → bloco → ordem), não a ordem que o banco devolveu.
    expect(catalogo.slice(0, 2).map((a) => a.label)).toEqual(["Primeira", "Segunda"]);
    expect(catalogo.slice(0, 2).every((a) => a.origem === "proprio")).toBe(true);

    // As de Dia 2 entram na MESMA lista, marcadas como conteúdo do Maestro.
    const embarcadas = catalogo.filter((a) => a.origem === "maestro").map((a) => a.id);
    expect(CHAVES_DIA2.length).toBeGreaterThan(0);
    expect(embarcadas).toEqual(CHAVES_DIA2);
  });

  it("Vanguard: lista as aulas na ordem do módulo e da aula", async () => {
    tabelas = {
      vanguard: {
        trilha_modulos: [
          { id: "m2", title: "Módulo 2", sort_order: 2 },
          { id: "m1", title: "Módulo 1", sort_order: 1 },
        ],
        trilha_aulas: [
          { id: "a-m2", module_id: "m2", title: "Aula do M2", sort_order: 1 },
          { id: "a-m1-2", module_id: "m1", title: "Segunda do M1", sort_order: 2 },
          { id: "a-m1-1", module_id: "m1", title: "Primeira do M1", sort_order: 1 },
        ],
      },
    };

    const catalogo = await fetchCatalogo(VANGUARD);

    expect(catalogo.map((a) => a.id)).toEqual(["a-m1-1", "a-m1-2", "a-m2"]);
    expect(catalogo[0].hint).toBe("Módulo 1");
  });
});

describe("conteúdo do cliente (busca em lote)", () => {
  it("Focus: soma as atividades do Maestro quando o cliente está inscrito no evento", async () => {
    tabelas = {
      atlas: {
        activity_submissions: [
          { user_id: "u-1", activity_key: "atlas-a" },
          { user_id: "u-1", activity_key: "atlas-a" },
          { user_id: "u-1", activity_key: "atlas-b" },
          // Fora do recorte pedido: tem que ser ignorado.
          { user_id: "u-9", activity_key: "atlas-a" },
        ],
        event_enrollments: [{ user_id: "u-1" }],
      },
      maestro: { activity_submissions: [{ user_id: "u-1", activity_key: CHAVES_DIA2[0] }] },
    };

    const lote = await fetchConteudoEmLote(["u-1"]);
    const conteudo = lote.focus["u-1"];

    expect(conteudo.porAtividade["atlas-a"]).toBe(2);
    expect(conteudo.porAtividade["atlas-b"]).toBe(1);
    expect(conteudo.porAtividade[CHAVES_DIA2[0]]).toBe(1);
    expect(conteudo.total).toBe(4);
    expect(lote.focus["u-9"]).toBeUndefined();
    // A consulta ao Maestro é restrita às chaves do evento.
    expect(maestroIn).toEqual(CHAVES_DIA2);
  });

  it("Focus: cliente NÃO inscrito não tem conteúdo do Maestro contado como do evento", async () => {
    tabelas = {
      atlas: {
        activity_submissions: [{ user_id: "u-2", activity_key: "atlas-a" }],
        event_enrollments: [],
      },
      // Mesmo havendo respostas no Maestro, elas são do produto Maestro dele.
      maestro: { activity_submissions: [{ user_id: "u-2", activity_key: CHAVES_DIA2[0] }] },
    };

    const lote = await fetchConteudoEmLote(["u-2"]);

    expect(lote.focus["u-2"].total).toBe(1);
    expect(lote.focus["u-2"].porAtividade[CHAVES_DIA2[0]]).toBeUndefined();
    expect(maestroIn).toBeNull();
  });

  it("devolve só as atividades realizadas, e entrada vazia para quem não fez nada", async () => {
    tabelas = {
      atlas: {
        activity_submissions: [{ user_id: "u-1", activity_key: "atlas-a" }],
        event_enrollments: [],
      },
    };

    const lote = await fetchConteudoEmLote(["u-1", "u-2"]);

    // Quem fez: só a chave que tem conteúdo aparece.
    expect(Object.keys(lote.focus["u-1"].porAtividade)).toEqual(["atlas-a"]);
    // Quem não fez: entrada existe e está vazia — é assim que a pílula
    // distingue "nada a excluir" de "ainda carregando".
    expect(lote.focus["u-2"]).toEqual({ porAtividade: {}, total: 0 });
  });

  it("Vanguard: conta respostas e também a conclusão da aula, por usuário", async () => {
    tabelas = {
      vanguard: {
        trilhas_questions: [
          { id: "q1", aula_id: "aula-1" },
          { id: "q2", aula_id: "aula-1" },
        ],
        trilhas_responses: [
          { user_id: "u-1", question_id: "q1" },
          { user_id: "u-1", question_id: "q2" },
          { user_id: "u-2", question_id: "q1" },
        ],
        // Aula de vídeo (sem pergunta): o único registro é a conclusão.
        trilha_aula_completions: [
          { user_id: "u-1", aula_id: "aula-1" },
          { user_id: "u-1", aula_id: "aula-video" },
        ],
      },
    };

    const lote = await fetchConteudoEmLote(["u-1", "u-2"]);

    expect(lote.vanguard["u-1"].porAtividade["aula-1"]).toBe(3); // 2 respostas + 1 conclusão
    expect(lote.vanguard["u-1"].porAtividade["aula-video"]).toBe(1);
    expect(lote.vanguard["u-1"].total).toBe(4);
    expect(lote.vanguard["u-2"].total).toBe(1);
  });

  it("recorte vazio não consulta nada", async () => {
    const lote = await fetchConteudoEmLote([]);
    expect(lote).toEqual({ vanguard: {}, maestro: {}, focus: {}, salus: {} });
  });
});

describe("exclusão", () => {
  it("Focus: módulo todo apaga o próprio schema com chave nula e o Maestro chave por chave", async () => {
    const chaves = [CHAVES_DIA2[0], CHAVES_DIA2[1]];

    await excluirModuloTodo(FOCUS, "u-1", "refazer evento", chaves);

    const atlas = rpcCalls.filter(([schema]) => schema === "atlas");
    expect(atlas).toHaveLength(1);
    expect(atlas[0][1]).toBe("admin_reset_submissions");
    expect(atlas[0][2]).toEqual({
      p_user_id: "u-1",
      p_activity_key: null,
      p_reason: "refazer evento",
    });

    const maestro = rpcCalls.filter(([schema]) => schema === "maestro");
    expect(maestro.map(([, , args]) => args.p_activity_key)).toEqual(chaves);
    // A regra que protege o produto Maestro do cliente.
    expect(maestro.every(([, , args]) => args.p_activity_key !== null)).toBe(true);
  });

  it("Focus: sem atividade de Dia 2 com conteúdo, o Maestro não é tocado", async () => {
    await excluirModuloTodo(FOCUS, "u-1", null, []);

    expect(rpcCalls.filter(([schema]) => schema === "maestro")).toHaveLength(0);
  });

  it("atividade de Dia 2 é apagada na RPC do Maestro, não na do evento", async () => {
    await excluirAtividade(
      FOCUS,
      { id: CHAVES_DIA2[0], label: "Embed", origem: "maestro" },
      "u-1",
      null,
    );

    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0][0]).toBe("maestro");
    expect(rpcCalls[0][2].p_activity_key).toBe(CHAVES_DIA2[0]);
  });

  it("atividade própria do evento é apagada na RPC do próprio schema", async () => {
    await excluirAtividade(
      FOCUS,
      { id: "atlas-a", label: "Própria", origem: "proprio" },
      "u-1",
      null,
    );

    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0][0]).toBe("atlas");
    expect(rpcCalls[0][2].p_activity_key).toBe("atlas-a");
  });

  it("Vanguard usa admin_reset_trilhas com p_aula_id", async () => {
    await excluirAtividade(
      VANGUARD,
      { id: "aula-1", label: "Aula 1", origem: "proprio" },
      "u-1",
      "motivo",
    );
    await excluirModuloTodo(VANGUARD, "u-1", "motivo");

    expect(rpcCalls.map(([schema, fn]) => `${schema}.${fn}`)).toEqual([
      "vanguard.admin_reset_trilhas",
      "vanguard.admin_reset_trilhas",
    ]);
    expect(rpcCalls[0][2].p_aula_id).toBe("aula-1");
    expect(rpcCalls[1][2].p_aula_id).toBeNull();
  });

  it("Maestro: módulo todo usa chave nula na RPC do Maestro", async () => {
    await excluirModuloTodo(MAESTRO, "u-1", null);

    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0][0]).toBe("maestro");
    expect(rpcCalls[0][2].p_activity_key).toBeNull();
  });
});
