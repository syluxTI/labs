import { describe, expect, it } from "vitest";
import { normalizarDia } from "../useProtocolo90";

describe("normalizarDia", () => {
  it("lê uma linha do banco com todos os blocos e descarta o que não serve", () => {
    const d = normalizarDia({
      engagement_id: "eng-1",
      data: "2026-11-16",
      responsavel: "Tauan",
      meta: "12",
      in_wpp: 10,
      amostras: [90, "100", null, "x"],
      perdas: { "Sem resposta": 2, Inventado: 5 },
      pessoas: { Sarah: { leads: "3", ag: 1 }, Vazio: {} },
      pendentes: [{ nome: " Ana ", temp: "Morno", etapa: "3 Qualificado" }, { nome: "", temp: "Quente" }, { nome: "Bia", temp: "Frio" }, null],
      conferido: "div",
      aud_nota: "6.5",
      rituais: { check: true },
    });
    expect(d.meta).toBe(12);
    expect(d.in_wpp).toBe(10);
    expect(d.in_tel).toBe(0);
    expect(d.amostras).toEqual([90, 100]);
    expect(d.perdas).toEqual({ "Sem resposta": 2 });
    expect(d.pessoas).toEqual({ Sarah: { leads: 3, ag: 1 }, Vazio: { leads: 0, ag: 0 } });
    expect(d.pendentes).toEqual([
      { nome: "Ana", temp: "Morno", etapa: "3 Qualificado", prox: "", dono: "", prazo: "" },
      { nome: "Bia", temp: "Quente", etapa: "", prox: "", dono: "", prazo: "" },
    ]);
    expect(d.conferido).toBe("div");
    expect(d.aud_nota).toBe(6.5);
    expect(d.rituais).toEqual({ check: true });
  });

  it("um conferido desconhecido vira pendente", () => {
    expect(normalizarDia({ engagement_id: "e", data: "2026-01-01", conferido: true }).conferido).toBe("");
  });
});
