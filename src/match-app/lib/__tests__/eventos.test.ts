import { describe, expect, it } from "vitest";
import {
  acontecendoAgora,
  camposDoInstante,
  contarSemResposta,
  dataCurta,
  fimDoEvento,
  instanteDosCampos,
  linkDoMapa,
  quandoEvento,
  respostaAberta,
  seloDaData,
  separarEventos,
} from "../eventos";

// Os horários dos eventos são sempre os de Brasília (UTC-3, sem horário de
// verão desde 2019), em qualquer fuso do aparelho.

describe("instanteDosCampos / camposDoInstante (formulário do admin)", () => {
  it("19h de Brasília é 22h UTC", () => {
    expect(instanteDosCampos("2026-12-04", "19:00")).toBe("2026-12-04T22:00:00.000Z");
  });

  it("23h30 de Brasília já é o dia seguinte em UTC", () => {
    expect(instanteDosCampos("2026-12-31", "23:30")).toBe("2027-01-01T02:30:00.000Z");
  });

  it("ida e volta dá os mesmos campos", () => {
    const iso = instanteDosCampos("2027-03-15", "08:05")!;
    expect(camposDoInstante(iso)).toEqual({ data: "2027-03-15", hora: "08:05" });
  });

  it("respeita o fuso pedido (horário de verão de Nova York)", () => {
    expect(instanteDosCampos("2026-07-01", "12:00", "America/New_York")).toBe("2026-07-01T16:00:00.000Z");
    expect(instanteDosCampos("2026-01-15", "12:00", "America/New_York")).toBe("2026-01-15T17:00:00.000Z");
  });

  it.each([
    ["", "19:00"],
    ["2026-12-04", ""],
    ["04/12/2026", "19:00"],
    ["2026-02-31", "10:00"],
    ["2026-13-01", "10:00"],
    ["2026-12-04", "24:00"],
  ])("campos inválidos (%s %s) dão null", (data, hora) => {
    expect(instanteDosCampos(data, hora)).toBeNull();
  });

  it("sem instante, campos vazios", () => {
    expect(camposDoInstante(null)).toEqual({ data: "", hora: "" });
  });
});

describe("textos de data", () => {
  const agora = new Date("2026-11-26T12:00:00Z");

  it("mesmo dia: dia da semana, data e intervalo", () => {
    expect(
      quandoEvento({ starts_at: "2026-12-03T22:00:00Z", ends_at: "2026-12-04T01:00:00Z" }, agora),
    ).toBe("quinta, 3 de dezembro · 19h às 22h");
  });

  it("sem término: só a hora de início, com minutos quando houver", () => {
    expect(quandoEvento({ starts_at: "2026-12-03T22:30:00Z", ends_at: null }, agora)).toBe(
      "quinta, 3 de dezembro · 19h30",
    );
  });

  it("termina em outro dia", () => {
    expect(
      quandoEvento({ starts_at: "2026-12-04T12:00:00Z", ends_at: "2026-12-05T15:00:00Z" }, agora),
    ).toBe("sexta, 4 de dezembro, 9h até 5 de dezembro, 12h");
  });

  it("mostra o ano só quando não é o corrente", () => {
    expect(quandoEvento({ starts_at: "2027-01-10T13:00:00Z", ends_at: null }, agora)).toBe(
      "domingo, 10 de janeiro de 2027 · 10h",
    );
  });

  it("selo e data curta usam a hora de Brasília", () => {
    // 01h UTC do dia 4 = 22h do dia 3 em Brasília.
    expect(seloDaData("2026-12-04T01:00:00Z")).toEqual({ dia: "3", mes: "dez", semana: "qui" });
    expect(dataCurta("2026-12-04T01:00:00Z")).toBe("03/12/2026 · 22h");
  });
});

describe("próximos e anteriores", () => {
  const agora = new Date("2026-12-03T23:00:00Z"); // 20h de 3/12 em Brasília
  const ev = (id: string, starts_at: string, ends_at: string | null = null) => ({ id, starts_at, ends_at });

  it("sem término, o evento vale até o fim do dia em Brasília", () => {
    expect(fimDoEvento(ev("a", "2026-12-03T13:00:00Z")).toISOString()).toBe("2026-12-04T02:59:59.999Z");
  });

  it("separa e ordena: próximos do mais perto, anteriores do mais recente", () => {
    const lista = [
      ev("longe", "2026-12-20T22:00:00Z"),
      ev("passado-antigo", "2026-11-01T22:00:00Z", "2026-11-02T01:00:00Z"),
      ev("hoje-sem-fim", "2026-12-03T13:00:00Z"),
      ev("perto", "2026-12-05T22:00:00Z"),
      ev("passado-recente", "2026-12-01T22:00:00Z", "2026-12-02T01:00:00Z"),
    ];
    const { proximos, anteriores } = separarEventos(lista, agora);
    expect(proximos.map((e) => e.id)).toEqual(["hoje-sem-fim", "perto", "longe"]);
    expect(anteriores.map((e) => e.id)).toEqual(["passado-recente", "passado-antigo"]);
  });

  it("respostas fecham quando o evento começa", () => {
    expect(respostaAberta(ev("a", "2026-12-03T23:00:01Z"), agora)).toBe(true);
    expect(respostaAberta(ev("a", "2026-12-03T23:00:00Z"), agora)).toBe(false);
  });

  it("acontecendo agora: começou e não terminou", () => {
    expect(acontecendoAgora(ev("a", "2026-12-03T22:00:00Z", "2026-12-04T01:00:00Z"), agora)).toBe(true);
    expect(acontecendoAgora(ev("a", "2026-12-03T20:00:00Z", "2026-12-03T22:00:00Z"), agora)).toBe(false);
    expect(acontecendoAgora(ev("a", "2026-12-04T22:00:00Z"), agora)).toBe(false);
  });

  it("número da aba: só eventos abertos sem resposta", () => {
    const lista = [
      { starts_at: "2026-12-10T22:00:00Z", minha_resposta: null },
      { starts_at: "2026-12-11T22:00:00Z", minha_resposta: "confirmado" as const },
      { starts_at: "2026-12-12T22:00:00Z", minha_resposta: "recusado" as const },
      { starts_at: "2026-12-01T22:00:00Z", minha_resposta: null },
    ];
    expect(contarSemResposta(lista, agora)).toBe(1);
  });
});

describe("linkDoMapa", () => {
  it("monta a busca do Google Maps pelo endereço", () => {
    expect(linkDoMapa({ location: "Auditório", address: "Av. Paulista, 1000 - São Paulo" })).toBe(
      "https://www.google.com/maps/search/?api=1&query=Av.%20Paulista%2C%201000%20-%20S%C3%A3o%20Paulo",
    );
  });

  it("sem endereço não há link", () => {
    expect(linkDoMapa({ location: "Online", address: null })).toBeNull();
    expect(linkDoMapa({ location: "Online", address: "  " })).toBeNull();
  });
});
