import { describe, expect, it } from "vitest";
import { configVazia, diaTemConteudo, diaVazio } from "../modelo";

const ENG = "eng-1";
const CONFIG = { ...configVazia(ENG), coordenador: "Tauan", meta_dia: 10 };

describe("diaTemConteudo", () => {
  it("um dia recém-aberto, só com responsável e meta herdados da configuração, não tem conteúdo", () => {
    const o = diaVazio(ENG, "2026-11-16", CONFIG);
    expect(o.responsavel).toBe("Tauan");
    expect(o.meta).toBe(10);
    expect(diaTemConteudo(o)).toBe(false);
    expect(diaTemConteudo({ ...o, meta: 25 })).toBe(false);
    expect(diaTemConteudo({ ...o, responsavel: "Patricia" })).toBe(false);
  });

  it("qualquer número, texto, pendente, ritual marcado, amostra, perda, pessoa ou conferência conta como conteúdo", () => {
    const o = diaVazio(ENG, "2026-11-16", CONFIG);
    expect(diaTemConteudo({ ...o, in_wpp: 1 })).toBe(true);
    expect(diaTemConteudo({ ...o, compareceram: 3 })).toBe(true);
    expect(diaTemConteudo({ ...o, gargalo: "Fila às 11h" })).toBe(true);
    expect(diaTemConteudo({ ...o, ausencias: "   " })).toBe(false);
    expect(diaTemConteudo({ ...o, pendentes: [{ nome: "Ana", temp: "Quente", etapa: "", prox: "", dono: "", prazo: "" }] })).toBe(true);
    expect(diaTemConteudo({ ...o, rituais: { d1: false, ronda: true } })).toBe(true);
    expect(diaTemConteudo({ ...o, rituais: { d1: false } })).toBe(false);
    expect(diaTemConteudo({ ...o, amostras: [0, 90] })).toBe(true);
    expect(diaTemConteudo({ ...o, perdas: { "Sem resposta": 2 } })).toBe(true);
    expect(diaTemConteudo({ ...o, pessoas: { Sarah: { leads: 0, ag: 1 } } })).toBe(true);
    expect(diaTemConteudo({ ...o, pessoas: { Sarah: { leads: 0, ag: 0 } } })).toBe(false);
    expect(diaTemConteudo({ ...o, conferido: "ok" })).toBe(true);
  });
});
