import { describe, it, expect } from "vitest";
import {
  StudioPolicies,
  hoursUntil,
  isEligibleForFreeCancellation,
  isEligibleForReschedule,
  isUnlimitedCredits,
  addDaysToIso,
  toIsoDateOnly,
} from "@/server/domain/policies";

describe("Studio Policies & Calculations", () => {
  it("defines standard studio constants", () => {
    expect(StudioPolicies.FREE_CANCELLATION_HOURS).toBe(12);
    expect(StudioPolicies.CORPORATE_FREE_CANCELLATION_HOURS).toBe(24);
    expect(StudioPolicies.FREE_RESCHEDULE_HOURS).toBe(4);
    expect(StudioPolicies.UNLIMITED_CREDITS_THRESHOLD).toBe(999);
  });

  describe("hoursUntil", () => {
    it("calculates hours correctly for future time", () => {
      const now = new Date("2026-08-14T10:00:00Z");
      const future = "2026-08-14T16:00:00Z";
      expect(hoursUntil(future, now)).toBe(6);
    });

    it("calculates negative hours for past time", () => {
      const now = new Date("2026-08-14T10:00:00Z");
      const past = "2026-08-14T08:00:00Z";
      expect(hoursUntil(past, now)).toBe(-2);
    });
  });

  describe("isEligibleForFreeCancellation", () => {
    const now = new Date("2026-08-14T12:00:00Z");

    it("returns true when class is exactly 12 hours away", () => {
      const startsAt = "2026-08-15T00:00:00Z";
      expect(isEligibleForFreeCancellation(startsAt, 12, now)).toBe(true);
    });

    it("returns true when class is more than 12 hours away", () => {
      const startsAt = "2026-08-15T06:00:00Z";
      expect(isEligibleForFreeCancellation(startsAt, 12, now)).toBe(true);
    });

    it("returns false when class is less than 12 hours away (late cancellation)", () => {
      const startsAt = "2026-08-14T20:00:00Z";
      expect(isEligibleForFreeCancellation(startsAt, 12, now)).toBe(false);
    });

    it("supports corporate 24 hour threshold", () => {
      const startsAt18h = "2026-08-15T06:00:00Z"; // 18h away
      expect(isEligibleForFreeCancellation(startsAt18h, 24, now)).toBe(false);

      const startsAt30h = "2026-08-15T18:00:00Z"; // 30h away
      expect(isEligibleForFreeCancellation(startsAt30h, 24, now)).toBe(true);
    });
  });

  describe("isEligibleForReschedule", () => {
    const now = new Date("2026-08-14T12:00:00Z");

    it("allows reschedule when >= 4 hours before class", () => {
      const startsAt5h = "2026-08-14T17:00:00Z";
      expect(isEligibleForReschedule(startsAt5h, now)).toBe(true);
    });

    it("disallows reschedule when < 4 hours before class", () => {
      const startsAt3h = "2026-08-14T15:00:00Z";
      expect(isEligibleForReschedule(startsAt3h, now)).toBe(false);
    });
  });

  describe("isUnlimitedCredits", () => {
    it("identifies unlimited credit tiers", () => {
      expect(isUnlimitedCredits(999)).toBe(true);
      expect(isUnlimitedCredits(1000)).toBe(true);
      expect(isUnlimitedCredits(998)).toBe(false);
      expect(isUnlimitedCredits(10)).toBe(false);
      expect(isUnlimitedCredits(0)).toBe(false);
    });
  });

  describe("Date helpers", () => {
    it("addDaysToIso correctly adds days", () => {
      expect(addDaysToIso("2026-08-14", 30)).toBe("2026-09-13");
      expect(addDaysToIso("2026-01-01", 10)).toBe("2026-01-11");
    });

    it("toIsoDateOnly extracts YYYY-MM-DD", () => {
      const date = new Date("2026-08-14T15:30:00Z");
      expect(toIsoDateOnly(date)).toBe("2026-08-14");
    });
  });
});
