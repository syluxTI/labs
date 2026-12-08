import { describe, it, expect } from "vitest";
import {
  isSlotWithinLeadTime,
  LEADER_MIN_LEAD_TIME_HOURS,
  slotStartMs,
  earliestBookableDay,
} from "../booking-rules";

/**
 * Regra de 24h de antecedência para bookings de cliente no CORE.
 * `isSlotWithinLeadTime` retorna `true` quando o slot está MAIS PERTO de
 * `now` do que o lead time permite — ou seja, deve ser bloqueado/escondido.
 */
describe("isSlotWithinLeadTime", () => {
  // Âncora fixa pra não depender de Date.now() real. Os slots são horário de
  // Brasília, então a âncora também é (12:00 BRT = 15:00Z).
  const now = new Date("2026-06-04T12:00:00-03:00").getTime();

  it("defaults to a 24h lead time", () => {
    expect(LEADER_MIN_LEAD_TIME_HOURS).toBe(24);
  });

  it("blocks a slot 23h out (within the window)", () => {
    // 2026-06-05 11:00 está 23h à frente de 2026-06-04 12:00.
    expect(isSlotWithinLeadTime("2026-06-05", "11:00", now)).toBe(true);
  });

  it("allows a slot 25h out (outside the window)", () => {
    expect(isSlotWithinLeadTime("2026-06-05", "14:00", now)).toBe(false);
  });

  it("blocks same-day slots", () => {
    expect(isSlotWithinLeadTime("2026-06-04", "18:00", now)).toBe(true);
  });

  it("treats exactly 24h ahead as allowed (boundary)", () => {
    // Slot exatamente 24h à frente: diff === 24h, não é MENOR que o limite.
    expect(isSlotWithinLeadTime("2026-06-05", "12:00", now)).toBe(false);
  });

  it("blocks a slot 1 minute short of 24h", () => {
    expect(isSlotWithinLeadTime("2026-06-05", "11:59", now)).toBe(true);
  });

  it("reads the slot as Brasília time, not the process timezone", () => {
    // Vitest roda com TZ=UTC, como o edge runtime. Um slot às 12:00 do dia
    // seguinte é 12:00 BRT — exatamente 24h à frente, e não 21h (o que daria
    // se "12:00" fosse lido como UTC).
    expect(slotStartMs("2026-06-05", "12:00")).toBe(
      Date.parse("2026-06-05T15:00:00Z"),
    );
    expect(isSlotWithinLeadTime("2026-06-05", "12:00:00", now)).toBe(false);
    // 24h01 à frente em BRT continua liberado; lido como UTC seria 21h01.
    expect(isSlotWithinLeadTime("2026-06-05", "12:01", now)).toBe(false);
  });

  it("respects a custom lead time", () => {
    // Com lead time de 48h, um slot 25h à frente é bloqueado.
    expect(isSlotWithinLeadTime("2026-06-05", "13:00", now, 48)).toBe(true);
  });
});

describe("earliestBookableDay", () => {
  it("is the Brasília calendar day of now + 24h", () => {
    const now = Date.parse("2026-09-29T13:00:00-03:00");
    expect(earliestBookableDay(now)).toBe("2026-09-30");
  });

  it("does not roll into the next day in UTC after 21:00 BRT", () => {
    // 22:00 BRT = 01:00Z do dia seguinte; o dia de Brasília continua sendo +1.
    const now = Date.parse("2026-09-29T22:00:00-03:00");
    expect(earliestBookableDay(now)).toBe("2026-09-30");
  });

  it("crosses the month on the last day", () => {
    const now = Date.parse("2026-09-30T10:00:00-03:00");
    expect(earliestBookableDay(now)).toBe("2026-10-01");
  });
});
