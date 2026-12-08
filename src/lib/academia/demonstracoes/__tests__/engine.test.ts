import { describe, expect, it } from "vitest";
import {
  ALLK,
  CONC,
  DF,
  blankState,
  calcula,
  dfcVals,
  health,
  parseNum,
  progresso,
  sanitizeState,
  years,
  type EstadoDoQuestionario,
} from "../engine";

const CASO: EstadoDoQuestionario = {
  id: { setor: "Serviços médicos", responsavel: "Karine Farias", ano0: "2025", ano1: "2026" },
  v: [
    {
      caixa: "160", aplic: "240", clientes: "330", estoques: "90", outAC: "40",
      rlp: "30", invest: "0", imob: "1450", intang: "60",
      fornec: "110", empCP: "220", obrig: "230", outPC: "140",
      empLP: "520", outPNC: "60", capital: "500", reservas: "620",
      rb: "4200", ded: "462", cmv: "1380", dv: "310", da: "880",
      outras: "380", depr: "190", recfin: "40", despfin: "120", ir: "170",
    },
    {
      caixa: "110", aplic: "120", clientes: "470", estoques: "130", outAC: "50",
      rlp: "30", invest: "0", imob: "2050", intang: "80",
      fornec: "150", empCP: "250", obrig: "270", outPC: "170",
      empLP: "950", outPNC: "60", capital: "500", reservas: "690",
      rb: "4850", ded: "534", cmv: "1650", dv: "390", da: "1020",
      outras: "420", depr: "260", recfin: "25", despfin: "210", ir: "190",
    },
  ],
  o: {},
  txt: {},
  itens: [],
  ocultas: {},
};

describe("engine das Demonstrações Financeiras", () => {
  it("fecha o balanço e apura a DRE do exercício atual", () => {
    const c = calcula(CASO);
    const atual = c.R[1];

    expect(atual.AC).toBe(880);
    expect(atual.ANC).toBe(2160);
    expect(atual.AT).toBe(3040);
    expect(atual.PT).toBe(3040);
    expect(atual.RL).toBe(4316);
    expect(atual.LB).toBe(2666);
    expect(atual.EBITDA).toBe(836);
    expect(atual.EBIT).toBe(576);
    expect(atual.LAIR).toBe(391);
    expect(atual.LL).toBe(201);
  });

  it("calcula capital de giro e dívida líquida", () => {
    const atual = calcula(CASO).R[1];

    expect(atual.NCG).toBe(60);
    expect(atual.T).toBe(-20);
    expect(atual.CDG).toBe(40);
    expect(atual.DL).toBe(970);
  });

  it("resume a saúde financeira do exercício atual numa nota de 0 a 100", () => {
    const c = calcula(CASO);

    expect(c.health).not.toBeNull();
    expect(c.health.score).toBeGreaterThan(0);
    expect(c.health.score).toBeLessThanOrEqual(100);
    expect(c.health.counts.good + c.health.counts.warn + c.health.counts.bad).toBe(13);
  });

  it("não calcula nada sem saldos lançados", () => {
    const c = calcula(blankState());

    expect(c.R[0].has).toBe(false);
    expect(c.R[1].has).toBe(false);
    expect(c.health).toBeNull();
    expect(Object.values(c.valores).every((v) => Number.isNaN(v))).toBe(true);
  });

  it("conta o preenchimento por bloco", () => {
    const p = progresso(CASO);

    expect(p.blocos.find((b) => b.k === "bp1").n).toBe(17);
    expect(p.blocos.find((b) => b.k === "dre1").n).toBe(10);
    expect(p.blocos.find((b) => b.k === "orc").n).toBe(0);
    expect(p.blocos.find((b) => b.k === "txt").n).toBe(0);
    expect(p.n).toBe(54);
  });

  it("lê os números como a pessoa digita", () => {
    expect(parseNum("1.350")).toBe(1350);
    expect(parseNum("1350,5")).toBe(1350.5);
    expect(parseNum("(140)")).toBe(-140);
    expect(parseNum("−140")).toBe(-140);
    expect(parseNum("")).toBeNaN();
  });

  it("só aceita do banco as chaves conhecidas, como texto", () => {
    const S = sanitizeState({
      id: { setor: "Indústria", invadido: "x", ano1: 2026 },
      v: [{ caixa: "100", inventado: "9" }, { caixa: 200 }],
      o: { rb: "5100", caixa: "1" },
      txt: { bp: "nota", outro: "x" },
    });

    expect(S.id.setor).toBe("Indústria");
    expect(S.id.ano1).toBe("2026");
    expect(S.id).not.toHaveProperty("invadido");
    expect(S.v[0].caixa).toBe("100");
    expect(S.v[0]).not.toHaveProperty("inventado");
    expect(S.v[1].caixa).toBe("200");
    expect(S.o).toEqual({ rb: "5100" });
    expect(S.txt).toEqual({ bp: "nota" });
    expect(S.itens).toEqual([]);
    expect(S.ocultas).toEqual({});
  });

  it("guarda as contas criadas pelo aluno e os valores lançados nelas", () => {
    const S = sanitizeState({
      itens: [
        { conta: "custom_AC_1", grupo: "AC", nome: "Adiantamentos a fornecedores" },
        { conta: "custom_dre_2", grupo: "dre", nome: "Royalties" },
      ],
      v: [{ custom_AC_1: "120", caixa: "10" }, { custom_AC_1: "140" }],
      o: { custom_dre_2: "90", rb: "500" },
    });

    expect(S.itens).toHaveLength(2);
    expect(S.itens[0]).toEqual({
      conta: "custom_AC_1",
      grupo: "AC",
      nome: "Adiantamentos a fornecedores",
    });
    expect(S.v[0].custom_AC_1).toBe("120");
    expect(S.v[1].custom_AC_1).toBe("140");
    expect(S.o.custom_dre_2).toBe("90");
  });

  it("recusa conta inventada, grupo inválido, duplicata e valor sem item declarado", () => {
    const S = sanitizeState({
      itens: [
        { conta: "custom_AC_1", grupo: "AC", nome: "Válida" },
        { conta: "custom_AC_1", grupo: "AC", nome: "Duplicata" },
        { conta: "custom_XX_1", grupo: "inexistente", nome: "Grupo inválido" },
        { conta: "caixa", grupo: "AC", nome: "Tentando sobrescrever conta fixa" },
        { conta: "drop table", grupo: "AC", nome: "Lixo" },
      ],
      v: [{ custom_AC_1: "10", custom_PC_9: "999" }],
    });

    expect(S.itens).toHaveLength(1);
    expect(S.itens[0].nome).toBe("Válida");
    expect(S.v[0].custom_AC_1).toBe("10");
    expect(S.v[0]).not.toHaveProperty("custom_PC_9");
  });

  it("só esconde contas que existem no plano fixo, por grupo", () => {
    const S = sanitizeState({
      ocultas: { AC: ["caixa", "nao_existe"], dre: ["rb"], fantasma: ["cmv"] },
    });

    expect(S.ocultas).toEqual({ AC: ["caixa"], dre: ["rb"] });
  });

  it("usa os anos lançados e cai num rótulo neutro sem eles", () => {
    expect(years(CASO)).toEqual(["2025", "2026"]);
    expect(years(blankState())).toEqual(["20X1", "20X2"]);
  });

  it("tem as 27 contas do plano de contas", () => {
    expect(ALLK).toHaveLength(27);
    expect(new Set(ALLK).size).toBe(27);
    expect(health([{ has: false }, { has: false }])).toBeNull();
  });
});

describe("DFC pelo método direto (CPC 03 R2, item 18a)", () => {
  const R = calcula(CASO).R;
  const d = dfcVals(R);

  it("deriva cada classe bruta ajustando a DRE pela variação patrimonial", () => {
    expect(d.recCli).toBe(4850 - (470 - 330));
    expect(d.pagForn).toBe(-(1650 + (130 - 90)) + (150 - 110));
    expect(d.pagDesp).toBe(-(390 + 1020 + 420) - (50 - 40) + (170 - 140));
    expect(d.pagTrib).toBe(-534 + (270 - 230));
    expect(d.opLP).toBe(-(30 - 30) + (60 - 60));

    expect(d.recCli).toBe(4710);
    expect(d.pagForn).toBe(-1650);
    expect(d.pagDesp).toBe(-1810);
    expect(d.pagTrib).toBe(-494);
  });

  it("fecha o caixa gerado pelas operações antes de juros e tributos sobre o lucro", () => {
    expect(d.CGO).toBe(d.recCli + d.pagForn + d.pagDesp + d.pagTrib + d.opLP);
    expect(d.CGO).toBe(756);
  });

  it("apresenta juros e IR em linhas próprias dentro do operacional (itens 31, 34A e 35)", () => {
    expect(d.jurosRec).toBe(25);
    expect(d.jurosPag).toBe(-210);
    expect(d.irPago).toBe(-190);
    expect(d.FCO).toBe(d.CGO + d.jurosRec + d.jurosPag + d.irPago);
    expect(d.FCO).toBe(381);
  });

  it("o método direto e a conciliação chegam ao MESMO caixa operacional", () => {
    expect(d.conc).toBe(d.FCO);
  });

  it("a conciliação do item 20A parte do lucro líquido e devolve o FCO", () => {
    const soma =
      d.ll + d.depr + d.cli + d.est + d.outAC + d.rlp + d.forn + d.obrig + d.outPC + d.outPNC;
    expect(d.ll).toBe(R[1].LL);
    expect(soma).toBe(d.conc);
  });

  it("a demonstração fecha: a variação apurada é a variação real do caixa", () => {
    expect(d.VAR).toBe(d.FCO + d.FCI + d.FCF);
    expect(d.cxF - d.cxI).toBe(d.VAR);
    expect(d.VAR).toBe(-170);
  });

  it("investimento e financiamento não mudaram com a troca de método", () => {
    expect(d.FCI).toBe(-880);
    expect(d.FCF).toBe(329);
  });

  it("o corpo da DFC lista classes brutas, e o lucro líquido só na conciliação", () => {
    const linhas = DF.filter(([k]) => k !== "h").map(([k]) => k);
    expect(linhas).toContain("recCli");
    expect(linhas).toContain("pagForn");
    expect(linhas).toContain("CGO");
    expect(linhas).not.toContain("ll");
    expect(linhas).not.toContain("cli");

    const conciliacao = CONC.map(([k]) => k);
    expect(conciliacao[0]).toBe("ll");
    expect(conciliacao).toContain("cli");
    expect(conciliacao.at(-1)).toBe("conc");
  });

  it("sem lançamento nenhum, tudo fica em zero em vez de NaN", () => {
    const vazio = calcula(blankState()).R;
    const z = dfcVals(vazio);
    for (const k of [...DF, ...CONC].map(([k]) => k).filter((k) => k !== "h")) {
      expect(Number.isFinite(z[k])).toBe(true);
      expect(z[k]).toBe(0);
    }
  });
});
