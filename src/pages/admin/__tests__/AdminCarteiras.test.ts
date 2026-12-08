import { describe, it, expect } from "vitest";
import { findSessionConflict } from "../AdminCarteiras";

describe("findSessionConflict", () => {
  it("returns null when there are no existing sessions", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    expect(findSessionConflict(moving, [])).toBeNull();
  });

  it("returns null when there are no moving sessions", () => {
    const existing = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    expect(findSessionConflict([], existing)).toBeNull();
  });

  it("returns null when sessions are on different dates", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    const existing = [{ session_date: "2026-03-11", start_time: "09:00", end_time: "10:00" }];
    expect(findSessionConflict(moving, existing)).toBeNull();
  });

  it("returns null when sessions are adjacent (end == start)", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    const existing = [{ session_date: "2026-03-10", start_time: "10:00", end_time: "11:00" }];
    expect(findSessionConflict(moving, existing)).toBeNull();
  });

  it("returns null when sessions are adjacent (reversed)", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "10:00", end_time: "11:00" }];
    const existing = [{ session_date: "2026-03-10", start_time: "08:00", end_time: "10:00" }];
    expect(findSessionConflict(moving, existing)).toBeNull();
  });

  it("returns null when sessions don't overlap on the same date", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    const existing = [{ session_date: "2026-03-10", start_time: "14:00", end_time: "15:00" }];
    expect(findSessionConflict(moving, existing)).toBeNull();
  });

  it("detects overlap when moving session starts during existing", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "09:30", end_time: "10:30" }];
    const existing = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00", company_name: "Acme" }];
    const result = findSessionConflict(moving, existing);
    expect(result).toContain("Conflito de horário");
    expect(result).toContain("2026-03-10");
    expect(result).toContain("Acme");
  });

  it("detects overlap when moving session ends during existing", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "08:00", end_time: "09:30" }];
    const existing = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00", company_name: "Beta" }];
    const result = findSessionConflict(moving, existing);
    expect(result).toContain("Conflito");
    expect(result).toContain("Beta");
  });

  it("detects overlap when moving session fully contains existing", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "08:00", end_time: "12:00" }];
    const existing = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    expect(findSessionConflict(moving, existing)).toContain("Conflito");
  });

  it("detects overlap when existing session fully contains moving", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    const existing = [{ session_date: "2026-03-10", start_time: "08:00", end_time: "12:00" }];
    expect(findSessionConflict(moving, existing)).toContain("Conflito");
  });

  it("detects overlap when sessions have identical times", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    const existing = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    expect(findSessionConflict(moving, existing)).toContain("Conflito");
  });

  it("uses fallback company name when not provided", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    const existing = [{ session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" }];
    expect(findSessionConflict(moving, existing)).toContain("outra empresa");
  });

  it("returns the first conflict found among multiple sessions", () => {
    const moving = [
      { session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" },
      { session_date: "2026-03-11", start_time: "14:00", end_time: "15:00" },
    ];
    const existing = [
      { session_date: "2026-03-10", start_time: "11:00", end_time: "12:00", company_name: "NoConflict" },
      { session_date: "2026-03-11", start_time: "14:30", end_time: "15:30", company_name: "Conflict Co" },
    ];
    const result = findSessionConflict(moving, existing);
    expect(result).toContain("2026-03-11");
    expect(result).toContain("Conflict Co");
  });

  it("returns null when multiple sessions have no overlaps", () => {
    const moving = [
      { session_date: "2026-03-10", start_time: "09:00", end_time: "10:00" },
      { session_date: "2026-03-10", start_time: "14:00", end_time: "15:00" },
      { session_date: "2026-03-11", start_time: "09:00", end_time: "10:00" },
    ];
    const existing = [
      { session_date: "2026-03-10", start_time: "10:00", end_time: "11:00" },
      { session_date: "2026-03-10", start_time: "15:00", end_time: "16:00" },
      { session_date: "2026-03-11", start_time: "10:00", end_time: "11:00" },
    ];
    expect(findSessionConflict(moving, existing)).toBeNull();
  });

  it("includes time details in the conflict message", () => {
    const moving = [{ session_date: "2026-03-10", start_time: "14:00", end_time: "15:00" }];
    const existing = [{ session_date: "2026-03-10", start_time: "14:30", end_time: "15:30", company_name: "Test" }];
    const result = findSessionConflict(moving, existing)!;
    expect(result).toContain("14:00–15:00");
    expect(result).toContain("14:30–15:30");
  });
});
