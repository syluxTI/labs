import { describe, it, expect } from "vitest";
import { slotIsoBrazil, slotOverlapsBusy, type BusyRange } from "@/lib/gcalBusy";

describe("slotIsoBrazil", () => {
  it("anexa segundos e offset -03:00 quando o time é HH:MM", () => {
    expect(slotIsoBrazil("2026-05-22", "09:30")).toBe("2026-05-22T09:30:00-03:00");
  });

  it("preserva time que já tem segundos", () => {
    expect(slotIsoBrazil("2026-05-22", "09:30:00")).toBe("2026-05-22T09:30:00-03:00");
  });
});

describe("slotOverlapsBusy", () => {
  const slotStart = slotIsoBrazil("2026-05-22", "09:30");
  const slotEnd = slotIsoBrazil("2026-05-22", "10:30");

  it("retorna false quando não há eventos busy", () => {
    expect(slotOverlapsBusy(slotStart, slotEnd, [])).toBe(false);
  });

  it("retorna true quando um evento sobrepõe o slot", () => {
    const busy: BusyRange[] = [
      { start: "2026-05-22T10:00:00-03:00", end: "2026-05-22T11:00:00-03:00" },
    ];
    expect(slotOverlapsBusy(slotStart, slotEnd, busy)).toBe(true);
  });

  it("retorna false para eventos adjacentes (busy termina quando o slot começa)", () => {
    const busy: BusyRange[] = [
      { start: "2026-05-22T08:30:00-03:00", end: "2026-05-22T09:30:00-03:00" },
    ];
    expect(slotOverlapsBusy(slotStart, slotEnd, busy)).toBe(false);
  });

  it("retorna false para eventos adjacentes (busy começa quando o slot termina)", () => {
    const busy: BusyRange[] = [
      { start: "2026-05-22T10:30:00-03:00", end: "2026-05-22T11:30:00-03:00" },
    ];
    expect(slotOverlapsBusy(slotStart, slotEnd, busy)).toBe(false);
  });

  it("trata all-day (date-only) como o dia inteiro ocupado", () => {
    const busy: BusyRange[] = [{ start: "2026-05-22", end: "2026-05-23" }];
    expect(slotOverlapsBusy(slotStart, slotEnd, busy)).toBe(true);
  });

  it("ignora ranges com datas inválidas em vez de bloquear", () => {
    const busy: BusyRange[] = [{ start: "lixo", end: "lixo" }];
    expect(slotOverlapsBusy(slotStart, slotEnd, busy)).toBe(false);
  });

  it("compara em UTC mesmo com offsets de TZ diferentes", () => {
    // Slot 09:30-10:30 -03:00 == 12:30-13:30 UTC. Evento em UTC sobreposto.
    const busy: BusyRange[] = [
      { start: "2026-05-22T13:00:00Z", end: "2026-05-22T14:00:00Z" },
    ];
    expect(slotOverlapsBusy(slotStart, slotEnd, busy)).toBe(true);
  });
});
