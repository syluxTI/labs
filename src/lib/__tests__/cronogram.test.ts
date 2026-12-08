import { describe, it, expect } from "vitest";
import {
  CRONOGRAM_MEETINGS,
  findSessionForMeeting,
  deriveMeetingStatus,
  buildCronogram,
} from "@/lib/cronogram";
import type { ConsultingSession } from "@/hooks/useConsulting";

const DEVOLUTIVA = CRONOGRAM_MEETINGS[0];
const KR1 = CRONOGRAM_MEETINGS[1];
const KR2 = CRONOGRAM_MEETINGS[2];

function session(overrides: Partial<ConsultingSession>): ConsultingSession {
  return {
    id: "s1",
    consultant_id: "c1",
    company_id: "co1",
    scheduled_by: null,
    session_date: "2026-06-01",
    start_time: "09:00",
    end_time: "10:00",
    status: "scheduled",
    session_type: "devolutiva",
    notes: null,
    meeting_url: null,
    meeting_code: null,
    kr_number: null,
    recording_status: null,
    recording_url: null,
    transcript_status: null,
    transcript_text: null,
    ...overrides,
  };
}

describe("findSessionForMeeting", () => {
  it("matches devolutiva by session_type", () => {
    const s = session({ session_type: "devolutiva" });
    expect(findSessionForMeeting([s], DEVOLUTIVA)).toBe(s);
    expect(findSessionForMeeting([s], KR1)).toBeNull();
  });

  it("matches followup by kr_number", () => {
    const kr1 = session({ id: "kr1", session_type: "followup", kr_number: 1 });
    expect(findSessionForMeeting([kr1], KR1)).toBe(kr1);
    expect(findSessionForMeeting([kr1], KR2)).toBeNull();
  });

  it("ignores cancelled and no_show sessions", () => {
    const cancelled = session({ status: "cancelled" });
    const noShow = session({ id: "s2", status: "no_show" });
    expect(findSessionForMeeting([cancelled, noShow], DEVOLUTIVA)).toBeNull();
  });

  it("returns the most recent match (sessions ordered asc)", () => {
    const old = session({ id: "old", session_date: "2026-01-01" });
    const recent = session({ id: "recent", session_date: "2026-06-01" });
    expect(findSessionForMeeting([old, recent], DEVOLUTIVA)).toBe(recent);
  });
});

describe("deriveMeetingStatus", () => {
  it("completed session → concluido", () => {
    const s = session({ status: "completed" });
    expect(deriveMeetingStatus(DEVOLUTIVA, [s], "devolutiva_completed")).toBe(
      "concluido",
    );
  });

  it("scheduled/confirmed session → agendado", () => {
    expect(
      deriveMeetingStatus(DEVOLUTIVA, [session({ status: "scheduled" })], ""),
    ).toBe("agendado");
    expect(
      deriveMeetingStatus(DEVOLUTIVA, [session({ status: "confirmed" })], ""),
    ).toBe("agendado");
  });

  it("falls back to journey_status when there is no session", () => {
    expect(deriveMeetingStatus(DEVOLUTIVA, [], "devolutiva_completed")).toBe(
      "concluido",
    );
    expect(
      deriveMeetingStatus(DEVOLUTIVA, [], "devolutiva_awaiting_schedule"),
    ).toBe("disponivel");
  });

  it("cancelled session does not block rescheduling", () => {
    const s = session({ status: "cancelled" });
    expect(deriveMeetingStatus(DEVOLUTIVA, [s], "devolutiva_awaiting_schedule")).toBe(
      "disponivel",
    );
  });

  it("completed KR1 does not affect KR2", () => {
    const kr1Done = session({
      session_type: "followup",
      kr_number: 1,
      status: "completed",
    });
    expect(deriveMeetingStatus(KR1, [kr1Done], "action_plan_kr1_doing")).toBe(
      "concluido",
    );
    expect(deriveMeetingStatus(KR2, [kr1Done], "action_plan_kr1_doing")).toBe(
      "bloqueado",
    );
  });
});

describe("buildCronogram", () => {
  it("returns one entry per meeting with status and session attached", () => {
    const devolutivaDone = session({ status: "completed" });
    const kr1Scheduled = session({
      id: "kr1",
      session_type: "followup",
      kr_number: 1,
      session_date: "2026-07-20",
    });
    const result = buildCronogram(
      [devolutivaDone, kr1Scheduled],
      "action_plan_kr1_doing",
    );

    expect(result).toHaveLength(CRONOGRAM_MEETINGS.length);
    expect(result[0]).toMatchObject({
      number: 1,
      status: "concluido",
      session: devolutivaDone,
    });
    expect(result[1]).toMatchObject({
      number: 2,
      status: "agendado",
      session: kr1Scheduled,
    });
    expect(result[2]).toMatchObject({ number: 3, session: null });
  });
});
