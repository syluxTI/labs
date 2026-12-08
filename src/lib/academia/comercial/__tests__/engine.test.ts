import { describe, expect, it } from "vitest";
import * as E from "../engine";
import { estadoDeExemplo, estadoVazio } from "../exemplo";

const exemplo = estadoDeExemplo();

describe("diasUteis", () => {
  it("conta de segunda a sexta e desconta feriados que caem em dia útil", () => {
    expect(E.diasUteis("2026-11-01", "2026-11-30", [])).toBe(21);
    expect(E.diasUteis("2026-11-01", "2026-11-30", ["2026-11-02"])).toBe(20);
    expect(E.diasUteis("2026-11-01", "2026-11-30", ["2026-11-15"])).toBe(21);
    expect(E.diasUteis("2026-11-01", "2026-11-30", ["2026-11-02", "2026-11-15", "2026-11-20"])).toBe(
      19,
    );
  });

  it("devolve zero quando o fim vem antes do início", () => {
    expect(E.diasUteis("2026-11-10", "2026-11-01", [])).toBe(0);
  });
});

describe("calendario", () => {
  it("usa a data de corte para separar decorridos de restantes", () => {
    const { cal } = E.calcula(exemplo);
    expect(cal.primeiro).toBe("2026-11-01");
    expect(cal.ultimo).toBe("2026-11-30");
    expect(cal.diasNoMes).toBe(19);
    expect(cal.decorridos).toBe(14);
    expect(cal.restantes).toBe(5);
  });

  it("grampeia o corte dentro do mês, como o MIN/MAX da planilha", () => {
    const depois = E.calendario({ ...exemplo.cfg, corte: "2027-03-10" });
    expect(depois.corte).toBe("2026-11-30");
    expect(depois.decorridos).toBe(depois.diasNoMes);

    const antes = E.calendario({ ...exemplo.cfg, corte: "2026-09-01" });
    expect(antes.decorridos).toBe(0);
    expect(antes.restantes).toBe(antes.diasNoMes);
  });
});

describe("painel SDR", () => {
  it("soma os lançamentos do mês por pessoa e fecha no total do time", () => {
    const { sdr, sdrTotal } = E.calcula(exemplo);
    expect(sdr.map((l) => l.nome)).toEqual(["Ana", "Bruno"]);
    expect(sdrTotal.leads).toBe(249);
    expect(sdrTotal.ligacoes).toBe(2174);
    expect(sdrTotal.agendadas).toBe(78);
    expect(sdrTotal.comparecidas).toBe(65);
    expect(sdrTotal.leads).toBe(sdr[0].leads + sdr[1].leads);
    expect(sdrTotal.comparecidas).toBe(sdr[0].comparecidas + sdr[1].comparecidas);
  });

  it("calcula as taxas do funil sobre os totais, não como média das pessoas", () => {
    const { sdrTotal } = E.calcula(exemplo);
    expect(sdrTotal.agendamentoComparecimento).toBeCloseTo(65 / 78, 10);
    expect(sdrTotal.noShow).toBeCloseTo(1 - 65 / 78, 10);
    expect(sdrTotal.leadAgendamento).toBeCloseTo(78 / 249, 10);
    expect(sdrTotal.leadVenda).toBeCloseTo(9 / 249, 10);
    expect(sdrTotal.ligacoesPorDia).toBeCloseTo(2174 / 14, 10);
  });

  it("mede a meta em reuniões comparecidas e projeta a tendência pelo ritmo", () => {
    const { sdrTotal, cal } = E.calcula(exemplo);
    expect(sdrTotal.meta).toBe(60);
    expect(sdrTotal.pctMeta).toBeCloseTo(65 / 60, 10);
    expect(sdrTotal.tendencia).toBeCloseTo((65 / cal.decorridos) * cal.diasNoMes, 10);
  });

  it("ignora lançamento de mês diferente do mês de referência", () => {
    const fora = {
      ...exemplo,
      sdr: [...exemplo.sdr, { ...exemplo.sdr[0], id: "x", data: "2026-12-01", leads: 999 }],
    };
    expect(E.calcula(fora).sdrTotal.leads).toBe(249);
  });
});

describe("painel Closer", () => {
  it("soma faturamento e deriva conversão, ticket e falta para a meta", () => {
    const { closerTotal } = E.calcula(exemplo);
    expect(closerTotal.reunioes).toBe(71);
    expect(closerTotal.vendas).toBe(14);
    expect(closerTotal.faturamento).toBe(57000);
    expect(closerTotal.conversao).toBeCloseTo(14 / 71, 10);
    expect(closerTotal.ticket).toBeCloseTo(57000 / 14, 10);
    expect(closerTotal.meta).toBe(100000);
    expect(closerTotal.falta).toBe(43000);
  });

  it("a meta diária necessária divide o que falta pelos dias úteis restantes", () => {
    const { closerTotal, cal } = E.calcula(exemplo);
    expect(closerTotal.metaDiaria).toBeCloseTo(43000 / cal.restantes, 10);
  });

  it("quando não há dias restantes, a meta diária vira o que falta", () => {
    const fim = E.calcula({ ...exemplo, cfg: { ...exemplo.cfg, corte: "2026-11-30" } });
    expect(fim.cal.restantes).toBe(0);
    expect(fim.closerTotal.metaDiaria).toBe(fim.closerTotal.falta);
  });

  it("classifica o status pelo realizado e pela tendência", () => {
    const base = E.calcula(exemplo);
    expect(base.closerTotal.status).toBe("Abaixo do ritmo");

    const batida = E.calcula({
      ...exemplo,
      cfg: { ...exemplo.cfg, metaFaturamento: 1000, closers: [{ id: "cl1", nome: "Carla", meta: 1000 }] },
    });
    expect(batida.closer[0].status).toBe("Meta batida");

    const semMeta = E.calcula({
      ...exemplo,
      cfg: { ...exemplo.cfg, closers: [{ id: "cl1", nome: "Carla", meta: 0 }] },
    });
    expect(semMeta.closer[0].status).toBe("Sem meta");
    expect(semMeta.closer[0].situacao).toBe("na");
  });
});

describe("painel Geral", () => {
  it("usa o faturamento dos Closers como realizado da empresa", () => {
    const { geral } = E.calcula(exemplo);
    expect(geral.meta).toBe(100000);
    expect(geral.realizado).toBe(57000);
    expect(geral.pctMeta).toBeCloseTo(0.57, 10);
    expect(geral.falta).toBe(43000);
  });

  it("projeta a tendência e compara com o ritmo ideal", () => {
    const { geral, cal } = E.calcula(exemplo);
    expect(geral.tendencia).toBeCloseTo((57000 / cal.decorridos) * cal.diasNoMes, 10);
    expect(geral.mediaDiaria).toBeCloseTo(57000 / cal.decorridos, 10);
    expect(geral.metaDiariaIdeal).toBeCloseTo(100000 / cal.diasNoMes, 10);
    expect(geral.metaDiariaNecessaria).toBeCloseTo(43000 / cal.restantes, 10);
    expect(geral.esperadoAteHoje).toBeCloseTo((100000 / cal.diasNoMes) * cal.decorridos, 10);
    expect(geral.diferenca).toBeCloseTo(geral.tendencia - 100000, 10);
    expect(geral.status).toBe("Abaixo do ritmo");
  });

  it("encadeia o funil ligando as etapas do SDR à venda do Closer", () => {
    const { geral } = E.calcula(exemplo);
    const porChave = Object.fromEntries(geral.funil.map((e) => [e.chave, e]));
    expect(geral.funil.map((e) => e.chave)).toEqual([
      "leads",
      "agendadas",
      "comparecidas",
      "vendas",
    ]);
    expect(porChave.leads.quantidade).toBe(249);
    expect(porChave.agendadas.conversao).toBeCloseTo(78 / 249, 10);
    expect(porChave.comparecidas.conversao).toBeCloseTo(65 / 78, 10);
    expect(porChave.vendas.quantidade).toBe(14);
    expect(porChave.vendas.conversao).toBeCloseTo(14 / 65, 10);
    expect(geral.conversaoTotal).toBeCloseTo(14 / 249, 10);
  });

  it("deixa as ligações fora das barras do funil, porque não são uma etapa", () => {
    const { geral, sdrTotal } = E.calcula(exemplo);
    expect(geral.funil.some((e) => e.chave === "ligacoes")).toBe(false);
    expect(sdrTotal.ligacoes).toBe(2174);
    const quantidades = geral.funil.map((e) => e.quantidade);
    expect(Math.max(...quantidades)).toBe(quantidades[0]);
  });
});

describe("serieDoRitmo", () => {
  it("tem um ponto por dia útil e acumula só até a data de corte", () => {
    const c = E.calcula(exemplo);
    const serie = E.serieDoRitmo(exemplo, c.cal);

    expect(serie).toHaveLength(c.cal.diasNoMes);
    expect(serie.some((p) => p.data === "2026-11-02")).toBe(false);
    expect(serie.some((p) => p.data === "2026-11-20")).toBe(false);
    expect(serie.filter((p) => p.decorrido)).toHaveLength(c.cal.decorridos);

    const ultimoDecorrido = serie.filter((p) => p.decorrido).at(-1);
    expect(ultimoDecorrido.realizado).toBe(c.geral.realizado);
    expect(serie.at(-1).realizado).toBe(c.geral.realizado);
    expect(serie.at(-1).ideal).toBeCloseTo(exemplo.cfg.metaFaturamento, 6);
  });

  it("a linha ideal cruza o esperado até hoje no último dia decorrido", () => {
    const c = E.calcula(exemplo);
    const serie = E.serieDoRitmo(exemplo, c.cal);
    const ultimoDecorrido = serie.filter((p) => p.decorrido).at(-1);
    expect(ultimoDecorrido.ideal).toBeCloseTo(c.geral.esperadoAteHoje, 6);
  });
});

describe("estado vazio", () => {
  it("não divide por zero em lugar nenhum", () => {
    const c = E.calcula(estadoVazio("2026-11"));
    const numeros = Object.values(c.valores);
    expect(numeros.length).toBeGreaterThan(0);
    for (const v of numeros) expect(Number.isFinite(v)).toBe(true);
    expect(c.geral.status).toBe("Sem meta");
    expect(c.sdrTotal.noShow).toBe(0);
    expect(c.closerTotal.ticket).toBe(0);
  });
});

describe("formatadores", () => {
  it("escrevem em pt-BR", () => {
    expect(E.N(2174)).toBe("2.174");
    expect(E.PCT(0.57)).toBe("57%");
    expect(E.PCT(0.1667)).toBe("16,7%");
    expect(E.R$(57000)).toContain("57.000");
    expect(E.dataCurta("2026-11-23")).toBe("23/11");
    expect(E.rotuloDoMes("2026-11")).toBe("Novembro de 2026");
  });
});
