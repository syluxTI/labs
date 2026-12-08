import { describe, expect, it } from "vitest";
import { ataTemResumo, ataVazia, limparAta } from "@/lib/academia/ata";

/**
 * A higiene da ata.
 *
 * Tudo aqui erra CALADO: nada quebra, a ata só sai com marcador vazio ou com
 * uma chave que significa "não tem" escrita de um segundo jeito.
 */
describe("limparAta", () => {
  it("tira espaços das pontas", () => {
    expect(limparAta({ resumo: "  texto  " })).toEqual({ resumo: "texto" });
  });

  // O caso real: a pessoa clica em "adicionar" e não preenche.
  it("descarta item vazio da lista", () => {
    expect(limparAta({ areas_prioritarias: ["Vendas", "", "   ", "Financeiro"] })).toEqual({
      areas_prioritarias: ["Vendas", "Financeiro"],
    });
  });

  // A distinção que evita um `IS NULL` errado depois: chave vazia some, não
  // vira "" nem [].
  it("chave que ficou vazia é REMOVIDA, não zerada", () => {
    const r = limparAta({ resumo: "   ", areas_prioritarias: [""], participantes: [] });
    expect(r).toEqual({});
    expect("resumo" in r).toBe(false);
    expect("areas_prioritarias" in r).toBe(false);
  });

  it("passo sem ação sai, mesmo com prazo", () => {
    expect(
      limparAta({ proximos_passos: [{ acao: "", prazo: "30 dias" }, { acao: "Revisar preços" }] }),
    ).toEqual({ proximos_passos: [{ acao: "Revisar preços" }] });
  });

  it("passo sem prazo não ganha prazo vazio", () => {
    const r = limparAta({ proximos_passos: [{ acao: "Fazer", prazo: "  " }] });
    expect(r.proximos_passos).toEqual([{ acao: "Fazer" }]);
    expect("prazo" in (r.proximos_passos![0] as object)).toBe(false);
  });

  it("prazo preenchido é mantido", () => {
    expect(limparAta({ proximos_passos: [{ acao: "Fazer", prazo: "30 dias" }] }).proximos_passos)
      .toEqual([{ acao: "Fazer", prazo: "30 dias" }]);
  });

  it("ata já limpa não muda", () => {
    const ata = {
      resumo: "ok",
      participantes: ["A", "B"],
      areas_prioritarias: ["Vendas"],
      proximos_passos: [{ acao: "Fazer", prazo: "7 dias" }],
    };
    expect(limparAta(ata)).toEqual(ata);
  });

  it("objeto vazio não quebra", () => {
    expect(limparAta({})).toEqual({});
  });

  it("é idempotente", () => {
    const suja = { resumo: " x ", areas_prioritarias: ["", "y"] };
    expect(limparAta(limparAta(suja))).toEqual(limparAta(suja));
  });
});

describe("ataVazia", () => {
  // Publicar vazia entrega um documento em branco ao aluno E some da fila da
  // equipe — desaparece do radar dos dois lados de uma vez.
  it("só de espaços e listas vazias conta como vazia", () => {
    expect(ataVazia({})).toBe(true);
    expect(ataVazia({ resumo: "   ", participantes: [""] })).toBe(true);
  });

  it("qualquer campo com conteúdo já basta", () => {
    expect(ataVazia({ resumo: "x" })).toBe(false);
    expect(ataVazia({ participantes: ["A"] })).toBe(false);
    expect(ataVazia({ proximos_passos: [{ acao: "Fazer" }] })).toBe(false);
  });
});

describe("ataTemResumo", () => {
  it("distingue ata com conteúdo mas sem resumo", () => {
    expect(ataTemResumo({ participantes: ["A"] })).toBe(false);
    expect(ataTemResumo({ resumo: "x" })).toBe(true);
    expect(ataTemResumo({ resumo: "  " })).toBe(false);
  });
});
