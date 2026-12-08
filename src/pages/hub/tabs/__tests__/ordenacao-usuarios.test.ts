import { describe, expect, it } from "vitest";
import { ORDENACOES, ordenarLista, type Acessores } from "../ordenacao-usuarios";

interface Item {
  nome: string;
  produtos: string[];
  data: string | null;
}

const ac: Acessores<Item> = {
  nome: (i) => i.nome,
  produtos: (i) => i.produtos,
  data: (i) => i.data,
};

const itens: Item[] = [
  { nome: "Zélia Comércio", produtos: ["core"], data: "2026-03-01T00:00:00Z" },
  { nome: "ação Serviços", produtos: ["vanguard", "match", "core"], data: "2026-01-15T00:00:00Z" },
  { nome: "Beta Ltda", produtos: [], data: null },
  { nome: "Alpha SA", produtos: ["maestro", "vanguard"], data: "2026-02-10T00:00:00Z" },
];

const nomes = (lista: Item[]) => lista.map((i) => i.nome);

describe("ordenarLista", () => {
  it("ordena por nome ignorando acento e caixa", () => {
    expect(nomes(ordenarLista(itens, "nome-asc", ac))).toEqual([
      "ação Serviços",
      "Alpha SA",
      "Beta Ltda",
      "Zélia Comércio",
    ]);
    expect(nomes(ordenarLista(itens, "nome-desc", ac))).toEqual([
      "Zélia Comércio",
      "Beta Ltda",
      "Alpha SA",
      "ação Serviços",
    ]);
  });

  it("ordena por quantidade de produtos, desempatando pelo nome", () => {
    expect(nomes(ordenarLista(itens, "produtos-desc", ac))).toEqual([
      "ação Serviços",
      "Alpha SA",
      "Zélia Comércio",
      "Beta Ltda",
    ]);
    expect(nomes(ordenarLista(itens, "produtos-asc", ac))).toEqual([
      "Beta Ltda",
      "Zélia Comércio",
      "Alpha SA",
      "ação Serviços",
    ]);
  });

  it("ordena por data, com datas ausentes no fim da mais recente e no início da mais antiga", () => {
    expect(nomes(ordenarLista(itens, "data-desc", ac))).toEqual([
      "Zélia Comércio",
      "Alpha SA",
      "ação Serviços",
      "Beta Ltda",
    ]);
    expect(nomes(ordenarLista(itens, "data-asc", ac))).toEqual([
      "Beta Ltda",
      "ação Serviços",
      "Alpha SA",
      "Zélia Comércio",
    ]);
  });

  it("não altera a lista original", () => {
    const original = [...itens];
    ordenarLista(itens, "nome-asc", ac);
    expect(itens).toEqual(original);
  });

  it("toda opção do seletor é aceita", () => {
    for (const o of ORDENACOES) {
      expect(ordenarLista(itens, o.id, ac)).toHaveLength(itens.length);
    }
  });
});
