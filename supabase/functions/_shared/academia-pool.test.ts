import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { areaDaDor, professorDaVez, professoresElegiveis } from "./academia-pool.ts";

/**
 * O que sobra de lógica em TypeScript depois que a fila foi para o SQL.
 *
 * O RODÍZIO EM SI NÃO É TESTADO AQUI, e é de propósito: ele vive em
 * `academia.professor_da_vez()` porque tem três leitores (a listagem, o
 * agendamento e o painel do admin), e uma segunda cópia em TS divergiria em
 * silêncio. A verificação dele é no Postgres —
 * `supabase/tests/academia_area_da_dor.sql`, em transação revertida.
 *
 * O que sobra aqui é a fronteira: `null` quando não há ninguém elegível, erro
 * que sobe em vez de virar `null` silencioso, e a ÁREA chegando ao SQL. Confundir
 * "ninguém no pool" com "a consulta falhou" faria o agendamento dizer "sem
 * horários" quando o problema é outro — e ninguém iria procurar.
 */

function adminFalso(resposta: { data?: unknown; error?: unknown }) {
  const chamadas: { fn: string; args: unknown }[] = [];
  const api = {
    chamadas,
    schema: (_s: string) => api,
    rpc: (fn: string, args?: unknown) => {
      chamadas.push({ fn, args });
      return Promise.resolve({ data: null, error: null, ...resposta });
    },
  };
  // deno-lint-ignore no-explicit-any
  return api as any;
}

Deno.test("sem ninguém elegível, a vez é null", async () => {
  assertEquals(await professorDaVez(adminFalso({ data: null })), null);
});

Deno.test("com professor da vez, devolve o uuid", async () => {
  assertEquals(await professorDaVez(adminFalso({ data: "uuid-do-professor" })), "uuid-do-professor");
});

// A área é o filtro inteiro da entrega: se ela não chegar ao SQL, o rodízio
// volta a ser o pool inteiro e o aluno cai com o especialista errado — sem erro
// nenhum, que é o que torna a regressão difícil de ver.
Deno.test("a área da dor chega ao SQL como p_area", async () => {
  const admin = adminFalso({ data: "uuid" });
  await professorDaVez(admin, "financeiro");
  assertEquals(admin.chamadas[0], {
    fn: "professor_da_vez",
    args: { p_area: "financeiro" },
  });
});

// Sem área (diagnóstico não concluído, ou área não identificada) a chamada
// precisa dizer NULL explicitamente: é o que seleciona a sobrecarga de 1
// argumento no PostgREST e cai no pool inteiro de propósito.
Deno.test("sem área, p_area vai null explícito", async () => {
  const admin = adminFalso({ data: "uuid" });
  await professorDaVez(admin);
  assertEquals(admin.chamadas[0].args, { p_area: null });
});

// Erro de consulta NÃO pode virar `null`: a tela mostraria "nenhum horário
// disponível" e o problema real ficaria invisível.
Deno.test("erro sobe, não vira null", async () => {
  await assertRejects(() => professorDaVez(adminFalso({ error: new Error("falhou") })));
  await assertRejects(() => professoresElegiveis(adminFalso({ error: new Error("falhou") })));
  await assertRejects(() => areaDaDor(adminFalso({ error: new Error("falhou") }), "mat-1"));
});

Deno.test("lista de elegíveis vazia não quebra", async () => {
  assertEquals(await professoresElegiveis(adminFalso({ data: [] })), []);
  assertEquals(await professoresElegiveis(adminFalso({ data: null })), []);
});

// A RPC devolve TABLE — uma linha, ou nenhuma. Diagnóstico não concluído é o
// caso normal de "nenhuma", e não pode quebrar a listagem de horários.
Deno.test("sem diagnóstico concluído, a dor é null", async () => {
  assertEquals(await areaDaDor(adminFalso({ data: [] }), "mat-1"), null);
  assertEquals(await areaDaDor(adminFalso({ data: null }), "mat-1"), null);
});

Deno.test("com diagnóstico, devolve a primeira (e única) linha", async () => {
  const linha = { area: "financeiro", bloco_id: "b1", bloco_titulo: "Gestão Financeira", nota: 1.8 };
  assertEquals(await areaDaDor(adminFalso({ data: [linha] }), "mat-1"), linha);
});
