import { describe, expect, it } from "vitest";
// Pure helper shared by the Meet artifact pollers (CORE + Vanguard). Lives under
// supabase/functions but has no Deno-only top-level code, so it imports cleanly
// here. This guards the bug where a meeting code with multiple conference
// records (a real session + a few-second "blip") had its transcript dropped
// because the poller took records[length-1] (the oldest) instead of the session.
import { pickPrimaryConferenceRecord } from "../../supabase/functions/_shared/google-workspace.ts";

describe("pickPrimaryConferenceRecord", () => {
  it("returns null for empty input", () => {
    expect(pickPrimaryConferenceRecord([])).toBeNull();
  });

  it("picks the longest session over a short blip (API order: newest first)", () => {
    // Mirrors the real 2026-06-18 owner interview: a 1h32 session plus a
    // 3-second blip that the old records[length-1] logic wrongly selected.
    const records = [
      {
        name: "conferenceRecords/main",
        startTime: "2026-06-18T20:38:16.603688Z",
        endTime: "2026-06-18T22:10:18.384896Z",
      },
      {
        name: "conferenceRecords/blip",
        startTime: "2026-06-18T20:37:38.834353Z",
        endTime: "2026-06-18T20:37:42.284613Z",
      },
    ];
    expect(pickPrimaryConferenceRecord(records)?.name).toBe("conferenceRecords/main");
  });

  it("prefers an in-progress record (no endTime) as the active meeting", () => {
    const records = [
      { name: "conferenceRecords/ongoing", startTime: "2026-06-22T13:00:00Z" },
      {
        name: "conferenceRecords/ended",
        startTime: "2026-06-22T12:00:00Z",
        endTime: "2026-06-22T12:00:05Z",
      },
    ];
    expect(pickPrimaryConferenceRecord(records)?.name).toBe("conferenceRecords/ongoing");
  });

  it("returns the only record when there is just one", () => {
    const records = [
      {
        name: "conferenceRecords/solo",
        startTime: "2026-06-22T12:00:00Z",
        endTime: "2026-06-22T12:45:00Z",
      },
    ];
    expect(pickPrimaryConferenceRecord(records)?.name).toBe("conferenceRecords/solo");
  });
});
