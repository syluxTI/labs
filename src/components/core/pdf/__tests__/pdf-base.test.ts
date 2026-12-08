import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fmtBR } from "@/components/core/pdf/pdf-base";

/**
 * A data do PDF.
 *
 * O DEFEITO QUE ISTO TRANCA: "2026-08-01" sem hora é lido como meia-noite UTC.
 * Em -03 isso volta um dia, e a ata de 1º de agosto saía impressa como 31/07 —
 * num documento que a equipe entrega ao cliente, e cujo erro só apareceria se
 * alguém conferisse a data contra a agenda.
 *
 * `vitest.config.ts` fixa TZ=UTC — e em UTC o defeito NÃO aparece: o teste
 * passaria com ou sem o conserto, guardando nada. Por isso o bloco abaixo
 * troca o fuso para o de São Paulo durante os casos e devolve depois. Sem isso
 * este arquivo seria decorativo.
 */
describe("fmtBR no fuso do Brasil", () => {
  const fusoOriginal = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "America/Sao_Paulo";
  });
  afterAll(() => {
    process.env.TZ = fusoOriginal;
  });

  it("é mesmo -03 aqui dentro, senão o resto não prova nada", () => {
    expect(new Date(2026, 7, 1).getTimezoneOffset()).toBe(180);
  });

  it("data sem hora não recua um dia", () => {
    expect(fmtBR("2026-08-01")).toBe("01/08/2026");
  });
});

describe("fmtBR", () => {
  it("data sem hora imprime o mesmo dia que foi pedido", () => {
    expect(fmtBR("2026-08-01")).toBe("01/08/2026");
    expect(fmtBR("2026-01-01")).toBe("01/01/2026");
    expect(fmtBR("2026-12-31")).toBe("31/12/2026");
  });

  it("o primeiro dia do mês não vira o último do mês anterior", () => {
    for (const mes of ["01", "02", "03", "07", "08", "12"]) {
      expect(fmtBR(`2026-${mes}-01`)).toBe(`01/${mes}/2026`);
    }
  });

  it("aceita Date direto", () => {
    expect(fmtBR(new Date(2026, 7, 1))).toBe("01/08/2026");
  });

  // Marca de tempo completa é um instante absoluto: não leva o T00:00.
  it("timestamp com fuso continua sendo lido como instante", () => {
    expect(fmtBR("2026-08-01T15:00:00-03:00")).toBe("01/08/2026");
  });

  it("vazio e inválido devolvem travessão", () => {
    expect(fmtBR(null)).toBe("—");
    expect(fmtBR(undefined)).toBe("—");
    expect(fmtBR("")).toBe("—");
    expect(fmtBR("não é data")).toBe("—");
  });
});
