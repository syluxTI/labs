import { describe, expect, it } from "vitest";
// A lista de "quem comprou o quê": filtro da tela e exportação para o
// comercial. As duas erram caladas — filtro que engasga num campo nulo devolve
// menos gente do que existe, e CSV mal escapado corrompe a planilha sem avisar.
import { filterBuyers, productLabel, type CheckoutBuyer } from "@/hooks/useCheckoutOffers";
import { buyersToCsv } from "@/lib/export-csv";

function buyer(over: Partial<CheckoutBuyer> = {}): CheckoutBuyer {
  return {
    id: "o1",
    status: "paid",
    amount_cents: 100000,
    quantity: 1,
    payment_method: "credit_card",
    coupon_code: null,
    buyer_name: "Rodrigo Nunes",
    buyer_email: "rodrigo@betasolucoes.com",
    buyer_phone: "+5511987654321",
    buyer_document: "390.533.447-05",
    lp_answers: { faturamento: "500k-1m", areas: ["vendas", "marketing"] },
    created_at: "2026-08-20T12:00:00.000Z",
    paid_at: "2026-08-20T12:05:00.000Z",
    granted_at: "2026-08-20T12:05:10.000Z",
    granted_user_id: "u1",
    granted_company_id: "c1",
    company_name: "Beta Soluções",
    offer_id: "of-iron",
    offer_name: "IRON Business",
    offer_slug: "iron",
    bundle_id: "iron",
    bundle_name: "IRON Business",
    products: ["core", "match", "maestro"],
    ...over,
  };
}

describe("filterBuyers", () => {
  const todos = [
    buyer(),
    buyer({ id: "o2", buyer_name: "Marcos Tavares", buyer_email: "marcos@deltalog.com.br",
            buyer_phone: "+5541996655443", buyer_document: "11.222.333/0001-81",
            offer_id: "of-vanguard", offer_name: "Vanguard", bundle_id: "vanguard",
            products: ["vanguard", "match"], granted_at: null }),
    buyer({ id: "o3", status: "pending", buyer_name: "Ana Prado", buyer_email: "ana@clinica.com.br",
            buyer_phone: null, buyer_document: null, paid_at: null, granted_at: null,
            offer_id: "of-salus", offer_name: "BRL Salus | Agosto", bundle_id: null,
            products: ["salus"] }),
  ];

  it("sem filtro devolve tudo", () => {
    expect(filterBuyers(todos, {})).toHaveLength(3);
  });

  it("'só pagos' tira quem não pagou", () => {
    const r = filterBuyers(todos, { onlyPaid: true });
    expect(r.map((b) => b.id)).toEqual(["o1", "o2"]);
  });

  it("filtra por evento — é assim que se pergunta 'quem comprou o IRON?'", () => {
    const r = filterBuyers(todos, { offerId: "of-iron" });
    expect(r.map((b) => b.buyer_name)).toEqual(["Rodrigo Nunes"]);
  });

  it("busca por nome, e-mail, telefone, documento e nome do evento", () => {
    expect(filterBuyers(todos, { query: "marcos" }).map((b) => b.id)).toEqual(["o2"]);
    expect(filterBuyers(todos, { query: "deltalog" }).map((b) => b.id)).toEqual(["o2"]);
    expect(filterBuyers(todos, { query: "11987654321" }).map((b) => b.id)).toEqual(["o1"]);
    expect(filterBuyers(todos, { query: "390.533" }).map((b) => b.id)).toEqual(["o1"]);
    expect(filterBuyers(todos, { query: "salus" }).map((b) => b.id)).toEqual(["o3"]);
  });

  it("busca ignora maiúsculas e espaço em volta", () => {
    expect(filterBuyers(todos, { query: "  RODRIGO  " }).map((b) => b.id)).toEqual(["o1"]);
  });

  it("telefone e documento nulos não derrubam a busca dos outros", () => {
    // Ana não tem telefone nem documento; buscar por telefone não pode explodir
    // nem sumir com quem tem.
    expect(() => filterBuyers(todos, { query: "5511" })).not.toThrow();
    expect(filterBuyers(todos, { query: "5511" }).map((b) => b.id)).toEqual(["o1"]);
  });

  it("os filtros se combinam", () => {
    const r = filterBuyers(todos, { onlyPaid: true, offerId: "of-vanguard", query: "marcos" });
    expect(r.map((b) => b.id)).toEqual(["o2"]);
    expect(filterBuyers(todos, { onlyPaid: true, query: "ana" })).toEqual([]);
  });

  it("busca sem resultado devolve lista vazia, não a lista inteira", () => {
    expect(filterBuyers(todos, { query: "ninguém com esse nome" })).toEqual([]);
  });
});

describe("buyersToCsv", () => {
  it("uma linha por compra, com o programa aberto em produtos", () => {
    const csv = buyersToCsv([buyer()], productLabel);
    const [header, linha] = csv.split("\n");

    expect(header).toContain("Produtos liberados");
    expect(linha).toContain("Rodrigo Nunes");
    expect(linha).toContain("Core + Match + Maestro IA");
    // Valor em centavos vira reais com vírgula — a planilha é lida no Brasil.
    expect(linha).toContain("1000,00");
    // As respostas da LP viajam junto: é o ponto de trazê-las pra cá.
    expect(header).toContain("Respostas da LP");
    expect(linha).toContain("faturamento: 500k-1m");
    expect(linha).toContain("areas: vendas, marketing");
  });

  it("quem veio sem responder a LP não polui a planilha", () => {
    const csv = buyersToCsv([buyer({ lp_answers: null })], productLabel);
    expect(csv).not.toContain("null");
  });

  it("escapa vírgula e aspas — senão a planilha sai com as colunas trocadas", () => {
    const csv = buyersToCsv(
      [buyer({ buyer_name: 'Silva, Ana "Aninha"', offer_name: "IRON, turma 2" })],
      productLabel,
    );

    expect(csv).toContain('"Silva, Ana ""Aninha"""');
    expect(csv).toContain('"IRON, turma 2"');
  });

  it("campos vazios não viram 'null' na planilha", () => {
    const csv = buyersToCsv(
      [buyer({ buyer_phone: null, buyer_document: null, company_name: null, granted_at: null })],
      productLabel,
    );

    expect(csv).not.toContain("null");
    expect(csv).not.toContain("undefined");
  });

  it("sem compras, ainda sai o cabeçalho", () => {
    expect(buyersToCsv([], productLabel).split("\n")).toHaveLength(1);
  });
});
