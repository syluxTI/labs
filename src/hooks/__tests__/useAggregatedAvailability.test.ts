import { describe, it, expect } from "vitest";
import {
  isTimeBooked,
  FIXED_SLOTS,
  computeBookingMaxDate,
  BOOKING_WINDOW_DAYS,
} from "../useAggregatedAvailability";
import { addDays, format, startOfDay } from "date-fns";
import type { ConsultingSession } from "../useConsulting";

// ─── FIXED_SLOTS ──────────────────────────────────────────────────

describe("FIXED_SLOTS", () => {
  it("has 6 fixed session slots", () => {
    expect(FIXED_SLOTS).toHaveLength(6);
    expect(FIXED_SLOTS[0]).toEqual({ time: "09:30", endTime: "10:30" });
    expect(FIXED_SLOTS[1]).toEqual({ time: "11:00", endTime: "12:00" });
    expect(FIXED_SLOTS[2]).toEqual({ time: "14:00", endTime: "15:00" });
    expect(FIXED_SLOTS[3]).toEqual({ time: "15:30", endTime: "16:30" });
    expect(FIXED_SLOTS[4]).toEqual({ time: "17:00", endTime: "18:00" });
    expect(FIXED_SLOTS[5]).toEqual({ time: "18:00", endTime: "19:00" });
  });

  it("respects 30-minute buffer between adjacent slots, except the back-to-back 17:00/18:00 late slots", () => {
    const toMin = (t: string) => {
      const [h, m] = t.split(":").map(Number);
      return h * 60 + m;
    };
    for (let i = 1; i < FIXED_SLOTS.length; i++) {
      const prev = FIXED_SLOTS[i - 1];
      const curr = FIXED_SLOTS[i];
      // 18:00-19:00 foi adicionado colado ao 17:00-18:00 (sem o gap de 30min) a
      // pedido do produto, para o CS conseguir marcar reuniões às 18:00. O buffer
      // só impede um mesmo consultor de segurar os dois slots adjacentes — não há
      // risco de conflito de agendamento.
      if (prev.time === "17:00" && curr.time === "18:00") continue;
      // Either at least 30min gap, or the lunch break (≥60min)
      expect(toMin(curr.time) - toMin(prev.endTime)).toBeGreaterThanOrEqual(30);
    }
  });
});

// ─── computeBookingMaxDate ─────────────────────────────────────────

describe("computeBookingMaxDate", () => {
  const ymd = (d: Date) => format(d, "yyyy-MM-dd");

  it("anchors the window on minDate when minDate is in the future", () => {
    const now = new Date("2026-03-04T12:00:00");
    const minDate = startOfDay(new Date("2026-03-19T00:00:00")); // insight + 15
    const maxDate = computeBookingMaxDate(minDate, now);
    expect(ymd(maxDate)).toBe(ymd(addDays(minDate, BOOKING_WINDOW_DAYS)));
  });

  it("anchors the window on TODAY when minDate is already in the past", () => {
    // Regression: ILA concluiu o Insight 360° em 04/03, janela antiga
    // (minDate + 60 = 18/05) já tinha expirado em 02/06 → tudo cinza.
    const now = new Date("2026-06-02T09:00:00");
    const minDate = startOfDay(new Date("2026-03-19T00:00:00")); // past
    const maxDate = computeBookingMaxDate(minDate, now);
    expect(ymd(maxDate)).toBe(ymd(addDays(startOfDay(now), BOOKING_WINDOW_DAYS)));
    // E o teto está no futuro — o cliente volta a ter dias selecionáveis.
    expect(maxDate.getTime()).toBeGreaterThan(startOfDay(now).getTime());
  });

  it("never returns a max date in the past, even for a long-overdue diagnostic", () => {
    const now = new Date("2026-06-02T00:00:00");
    const minDate = startOfDay(new Date("2025-01-01T00:00:00")); // ~17 meses atrás
    const maxDate = computeBookingMaxDate(minDate, now);
    expect(maxDate.getTime()).toBeGreaterThan(startOfDay(now).getTime());
  });

  it("respects an explicit maxDate override regardless of the anchor", () => {
    const now = new Date("2026-06-02T00:00:00");
    const minDate = startOfDay(new Date("2026-03-19T00:00:00"));
    const explicit = new Date("2026-07-15T10:00:00");
    const maxDate = computeBookingMaxDate(minDate, now, explicit);
    expect(ymd(maxDate)).toBe("2026-07-15");
  });

  it("ignores an explicit maxDate that already passed and falls back to the default window", () => {
    // Regression: Novità entrou em action_plan_kr1_doing em 09/04, teto do
    // OKR (09/06) venceu antes de agendar a KR 1 → calendário todo vazio.
    const now = new Date("2026-07-16T09:00:00");
    const minDate = startOfDay(new Date("2026-07-17T00:00:00")); // tomorrow (skipBuffer)
    const explicit = new Date("2026-06-09T00:00:00"); // OKR start + 2 meses, no passado
    const maxDate = computeBookingMaxDate(minDate, now, explicit);
    expect(ymd(maxDate)).toBe(ymd(addDays(minDate, BOOKING_WINDOW_DAYS)));
    expect(maxDate.getTime()).toBeGreaterThan(minDate.getTime());
  });

  it("ignores an explicit maxDate before minDate (window would be empty)", () => {
    const now = new Date("2026-07-16T09:00:00");
    const minDate = startOfDay(new Date("2026-07-20T00:00:00"));
    const explicit = new Date("2026-07-18T00:00:00"); // futuro, mas antes do minDate
    const maxDate = computeBookingMaxDate(minDate, now, explicit);
    expect(ymd(maxDate)).toBe(ymd(addDays(minDate, BOOKING_WINDOW_DAYS)));
  });

  it("still honors an explicit maxDate equal to the anchor (single-day window)", () => {
    const now = new Date("2026-07-16T09:00:00");
    const minDate = startOfDay(new Date("2026-07-17T00:00:00"));
    const explicit = new Date("2026-07-17T15:00:00");
    const maxDate = computeBookingMaxDate(minDate, now, explicit);
    expect(ymd(maxDate)).toBe("2026-07-17");
  });
});

// ─── isTimeBooked ──────────────────────────────────────────────────

describe("isTimeBooked", () => {
  const makeSession = (
    startTime: string,
    endTime: string
  ): ConsultingSession => ({
    id: "s-1",
    consultant_id: "c-1",
    company_id: "company-1",
    scheduled_by: null,
    session_date: "2026-03-15",
    start_time: startTime,
    end_time: endTime,
    status: "scheduled",
    session_type: "devolutiva",
    notes: null,
    meeting_url: null,
  });

  it("returns false when sessions array is empty", () => {
    expect(isTimeBooked("09:00", "10:00", [])).toBe(false);
  });

  it("detects an exact time match", () => {
    const session = makeSession("09:00", "10:00");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(true);
  });

  it("detects overlapping session (starts during slot)", () => {
    const session = makeSession("09:30", "10:30");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(true);
  });

  it("detects overlapping session (ends during slot)", () => {
    const session = makeSession("08:30", "09:30");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(true);
  });

  it("detects session contained within slot", () => {
    const session = makeSession("09:15", "09:45");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(true);
  });

  it("detects slot contained within session", () => {
    const session = makeSession("08:00", "11:00");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(true);
  });

  it("returns false for session that ends exactly when slot starts", () => {
    const session = makeSession("08:00", "09:00");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(false);
  });

  it("returns false for session that starts exactly when slot ends", () => {
    const session = makeSession("10:00", "11:00");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(false);
  });

  it("returns false for non-overlapping session", () => {
    const session = makeSession("14:00", "15:00");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(false);
  });

  it("detects conflict among multiple sessions", () => {
    const sessions = [
      makeSession("07:00", "08:00"),
      makeSession("09:30", "10:30"), // overlaps
      makeSession("14:00", "15:00"),
    ];
    expect(isTimeBooked("09:00", "10:00", sessions)).toBe(true);
  });

  it("returns false when no session among multiple overlaps", () => {
    const sessions = [
      makeSession("07:00", "08:00"),
      makeSession("11:00", "12:00"),
      makeSession("14:00", "15:00"),
    ];
    expect(isTimeBooked("09:00", "10:00", sessions)).toBe(false);
  });

  it("handles HH:mm:ss format from database", () => {
    const session = makeSession("09:00:00", "10:00:00");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(true);
  });

  it("treats HH:mm vs HH:mm:ss boundary as non-overlapping (minutes-based compare)", () => {
    const session = makeSession("08:00:00", "09:00:00");
    expect(isTimeBooked("09:00", "10:00", [session])).toBe(false);
  });
});

// ─── isTimeBooked com buffer 30min ─────────────────────────────────

describe("isTimeBooked with 30-minute buffer", () => {
  const makeSession = (
    startTime: string,
    endTime: string
  ): ConsultingSession => ({
    id: "s-1",
    consultant_id: "c-1",
    company_id: "company-1",
    scheduled_by: null,
    session_date: "2026-03-15",
    start_time: startTime,
    end_time: endTime,
    status: "scheduled",
    session_type: "devolutiva",
    notes: null,
    meeting_url: null,
  });

  it("blocks slot that starts exactly when session ends", () => {
    const session = makeSession("10:00", "11:00");
    // Sem buffer: livre. Com buffer 30: bloqueado.
    expect(isTimeBooked("11:00", "12:00", [session], 0)).toBe(false);
    expect(isTimeBooked("11:00", "12:00", [session], 30)).toBe(true);
  });

  it("blocks slot that ends exactly when session starts", () => {
    const session = makeSession("11:00", "12:00");
    expect(isTimeBooked("10:00", "11:00", [session], 0)).toBe(false);
    expect(isTimeBooked("10:00", "11:00", [session], 30)).toBe(true);
  });

  it("blocks slot that starts 29 minutes after session ends", () => {
    const session = makeSession("10:00", "11:00");
    expect(isTimeBooked("11:29", "12:29", [session], 30)).toBe(true);
  });

  it("allows slot that starts exactly 30 minutes after session ends", () => {
    const session = makeSession("10:00", "11:00");
    expect(isTimeBooked("11:30", "12:30", [session], 30)).toBe(false);
  });

  it("allows slot when fixed slots respect the buffer", () => {
    // Reunião nas 09:30-10:30, próximo slot fixo 11:00-12:00 (30min gap)
    const session = makeSession("09:30", "10:30");
    expect(isTimeBooked("11:00", "12:00", [session], 30)).toBe(false);
  });

  it("blocks off-slot scenario: Vanguard reunião 10:00-11:00 bloqueia slot CORE 11:00", () => {
    const offSlotSession = makeSession("10:00", "11:00");
    expect(isTimeBooked("11:00", "12:00", [offSlotSession], 30)).toBe(true);
  });
});
