import { describe, expect, it } from "vitest";
import { planoParaKanban, separarSync } from "../plano-kanban";

const nomes = new Map([["u1", "Cliente Teste"]]);
const opts = { cycleId: "cy1", pilar: "operacao", nomesPorId: nomes };

describe("planoParaKanban", () => {
  it("cada ação com texto vira card; vazias e sem id ficam de fora", () => {
    const rows = planoParaKanban(
      [
        {
          week: 1,
          actions: [
            { id: "a1", text: "Mapear fluxo de entrada", owner: "u1" },
            { id: "a2", text: "   ", owner: "u1" },
            { id: "", text: "Sem id", owner: "" },
          ],
        },
        { week: 2, actions: [{ id: "a3", text: "Criar POP", owner: "u9" }] },
      ],
      opts,
    );
    expect(rows).toEqual([
      {
        cycle_id: "cy1",
        pilar: "operacao",
        action_key: "a1",
        week_number: 1,
        title: "Mapear fluxo de entrada",
        owner_name: "Cliente Teste",
        status: "pending",
      },
      {
        cycle_id: "cy1",
        pilar: "operacao",
        action_key: "a3",
        week_number: 2,
        title: "Criar POP",
        owner_name: null,
        status: "pending",
      },
    ]);
  });

  it("plano vazio ou ausente devolve lista vazia", () => {
    expect(planoParaKanban(null, opts)).toEqual([]);
    expect(planoParaKanban([{ week: 1, actions: [] }], opts)).toEqual([]);
  });
});

describe("separarSync", () => {
  it("divide por chave pilar:action_key preservando quem já existe", () => {
    const rows = planoParaKanban(
      [
        {
          week: 1,
          actions: [
            { id: "a1", text: "Já existe", owner: "" },
            { id: "a2", text: "Nova", owner: "" },
          ],
        },
      ],
      opts,
    );
    const { inserir, atualizar } = separarSync(rows, new Set(["operacao:a1"]));
    expect(inserir.map((r) => r.action_key)).toEqual(["a2"]);
    expect(atualizar.map((r) => r.action_key)).toEqual(["a1"]);
  });
});
