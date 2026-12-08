import { describe, expect, it } from "vitest";
import { cardNameFontSize, dayLabel, formatBRL, initials, threadTime, timeAgo } from "../format";

/** Datas e valores das telas do PWA, em pt-BR. */

const NOW = new Date(2026, 9, 19, 15, 0, 0); // 19/10/2026 15:00 (horário local)
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("timeAgo", () => {
  it("fala como gente: agora, minutos, horas, ontem, dias, data", () => {
    expect(timeAgo(ago(20_000), NOW)).toBe("agora");
    expect(timeAgo(ago(5 * MIN), NOW)).toBe("há 5 min");
    expect(timeAgo(ago(3 * HOUR), NOW)).toBe("há 3 h");
    expect(timeAgo(ago(30 * HOUR), NOW)).toBe("ontem");
    expect(timeAgo(ago(4 * DAY), NOW)).toBe("há 4 dias");
    expect(timeAgo(ago(20 * DAY), NOW)).toBe("29/09");
  });

  it("sem data ou data inválida → vazio", () => {
    expect(timeAgo(null, NOW)).toBe("");
    expect(timeAgo("não-é-data", NOW)).toBe("");
  });
});

describe("threadTime (lista de conversas)", () => {
  it("hoje mostra a hora; ontem mostra 'ontem'", () => {
    expect(threadTime(new Date(2026, 9, 19, 9, 5).toISOString(), NOW)).toBe("09:05");
    expect(threadTime(new Date(2026, 9, 18, 22, 0).toISOString(), NOW)).toBe("ontem");
  });

  it("mais de uma semana mostra dia/mês", () => {
    expect(threadTime(new Date(2026, 8, 1, 10, 0).toISOString(), NOW)).toBe("01/09");
  });
});

describe("dayLabel (separador do chat)", () => {
  it("Hoje, Ontem e data por extenso", () => {
    expect(dayLabel(new Date(2026, 9, 19, 8).toISOString(), NOW)).toBe("Hoje");
    expect(dayLabel(new Date(2026, 9, 18, 8).toISOString(), NOW)).toBe("Ontem");
    expect(dayLabel(new Date(2026, 2, 12, 8).toISOString(), NOW)).toBe("12 de março");
  });
});

describe("formatBRL e initials", () => {
  it("reais sem centavos", () => {
    expect(formatBRL(15000).replace(/\s/g, " ")).toBe("R$ 15.000");
    expect(formatBRL(null)).toBe("");
  });

  it("iniciais do nome (primeira e última palavra)", () => {
    expect(initials("PWA Teste B")).toBe("PB");
    expect(initials("Tech")).toBe("T");
    expect(initials("")).toBe("?");
  });
});

describe("cardNameFontSize", () => {
  it("nome curto cresce, nome longo encolhe", () => {
    expect(cardNameFontSize("Kanno")).toBe(30);
    expect(cardNameFontSize("Veniti Odontologia")).toBe(26);
    expect(cardNameFontSize("Inovar Estética Avançada")).toBe(22);
    expect(cardNameFontSize("Kanno Arquitetura e Planejamento")).toBe(19);
    expect(cardNameFontSize("Actual Assessoria Integral e Eventos Ltda")).toBe(17);
  });

  it("maiúsculas contam mais que minúsculas", () => {
    expect(cardNameFontSize("DHOM SOLUÇÕES ESTRATÉGICAS")).toBeLessThan(
      cardNameFontSize("Dhom Soluções Estratégicas"),
    );
  });

  it("sem nome não quebra", () => {
    expect(cardNameFontSize(null)).toBe(30);
    expect(cardNameFontSize("   ")).toBe(30);
  });
});
