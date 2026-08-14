import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb } from "../helpers/test-db";
import { adminReportService } from "@/server/services/admin-report-service";
import { userRepo } from "@/db/repositories/user-repo";
import { membershipRepo } from "@/db/repositories/membership-repo";
import { classRepo } from "@/db/repositories/class-repo";
import { paymentRepo } from "@/db/repositories/payment-repo";
import { checkinRepo } from "@/db/repositories/checkin-repo";

describe("Admin Reports Integration Tests", () => {
  let db: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("calculates dashboard stats correctly", async () => {
    const user = await userRepo.create(db, {
      name: "Stats Member",
      email: "stats@member.com",
      passwordHash: "h",
    });

    const plan = await membershipRepo.createPlan(db, {
      name: "Plan",
      priceCents: 5000,
      durationDays: 30,
      classCredits: 10,
    });

    await membershipRepo.create(db, {
      userId: user.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 10,
    });

    await classRepo.create(db, {
      name: "Upcoming 1",
      room: "A",
      capacity: 10,
      startsAt: new Date(Date.now() + 24 * 36e5).toISOString(),
    });

    await paymentRepo.create(db, {
      userId: user.id,
      amountCents: 5000,
      method: "card",
      status: "paid",
    });

    await checkinRepo.create(db, {
      userId: user.id,
      source: "front_desk",
    });

    const stats = await adminReportService.getDashboardStats(db);
    expect(stats.totalMembers).toBe(1);
    expect(stats.activeMemberships).toBe(1);
    expect(stats.upcomingClasses).toBe(1);
    expect(stats.revenueCents).toBe(5000);
    expect(stats.totalCheckins).toBe(1);
  });
});
