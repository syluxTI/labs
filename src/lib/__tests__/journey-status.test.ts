import { describe, it, expect } from "vitest";
import {
  isStatusAtOrAfter,
  isOnboardingCompleteByJourney,
  isInsightCompleteByJourney,
  isDevolutivaCompleteByJourney,
} from "@/lib/journey-status";

describe("journey-status milestone helpers", () => {
  describe("isStatusAtOrAfter", () => {
    it("is true at the exact target", () => {
      expect(isStatusAtOrAfter("devolutiva_awaiting_schedule", "devolutiva_awaiting_schedule")).toBe(true);
    });

    it("is true for a later status", () => {
      expect(isStatusAtOrAfter("action_plan_kr2_doing", "devolutiva_awaiting_schedule")).toBe(true);
    });

    it("is false for an earlier status", () => {
      expect(isStatusAtOrAfter("responding_forms", "devolutiva_awaiting_schedule")).toBe(false);
    });

    it("is false for unknown/legacy statuses", () => {
      expect(isStatusAtOrAfter("active", "devolutiva_awaiting_schedule")).toBe(false);
      expect(isStatusAtOrAfter("", "devolutiva_awaiting_schedule")).toBe(false);
    });
  });

  describe("isOnboardingCompleteByJourney", () => {
    it("is false during cadastro/approval, before onboarding", () => {
      expect(isOnboardingCompleteByJourney("client_pending_approval")).toBe(false);
      expect(isOnboardingCompleteByJourney("client_approved_cs")).toBe(false);
    });

    it("is false for unknown/legacy statuses (falls back to user_onboarding)", () => {
      expect(isOnboardingCompleteByJourney("")).toBe(false);
      expect(isOnboardingCompleteByJourney("active")).toBe(false);
    });

    // Regression: a client whose journey already advanced (responding forms,
    // devolutiva, KR execution…) must NOT have the nav locked just because no
    // user_onboarding row was ever marked complete.
    it("is true once the journey moves past cadastro into responding/execution", () => {
      expect(isOnboardingCompleteByJourney("responding_forms")).toBe(true);
      expect(isOnboardingCompleteByJourney("responding_devolutiva")).toBe(true);
      expect(isOnboardingCompleteByJourney("action_plan_kr2_doing")).toBe(true);
      expect(isOnboardingCompleteByJourney("cycle_completed")).toBe(true);
    });
  });

  describe("isInsightCompleteByJourney", () => {
    it("is false while still answering the Insight 360", () => {
      expect(isInsightCompleteByJourney("responding_forms")).toBe(false);
      expect(isInsightCompleteByJourney("responding_devolutiva")).toBe(false);
    });

    it("is true once devolutiva scheduling begins", () => {
      expect(isInsightCompleteByJourney("devolutiva_awaiting_schedule")).toBe(true);
    });

    // Regression: a client well into KR execution must NOT be treated as still
    // doing the Insight 360 (the "stuck in Insight 360" bug).
    it("is true throughout KR execution", () => {
      expect(isInsightCompleteByJourney("action_plan_kr1_doing")).toBe(true);
      expect(isInsightCompleteByJourney("action_plan_kr2_doing")).toBe(true);
      expect(isInsightCompleteByJourney("cycle_completed")).toBe(true);
    });
  });

  describe("isDevolutivaCompleteByJourney", () => {
    it("is false before the devolutiva meeting happens", () => {
      expect(isDevolutivaCompleteByJourney("devolutiva_awaiting_schedule")).toBe(false);
      expect(isDevolutivaCompleteByJourney("devolutiva_scheduled")).toBe(false);
    });

    it("is true once the devolutiva is completed", () => {
      expect(isDevolutivaCompleteByJourney("devolutiva_completed")).toBe(true);
      expect(isDevolutivaCompleteByJourney("devolutiva_pending_approval")).toBe(true);
    });

    // Regression: a client executing KRs must land on the execution dashboard
    // even if the consulting_sessions row is out of sync.
    it("is true throughout KR execution", () => {
      expect(isDevolutivaCompleteByJourney("action_plan_kr2_doing")).toBe(true);
      expect(isDevolutivaCompleteByJourney("meeting_kr3_scheduled")).toBe(true);
    });
  });
});
