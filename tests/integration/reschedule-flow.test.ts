import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb } from "../helpers/test-db";
import { bookingService } from "@/server/services/booking-service";
import { rescheduleService } from "@/server/services/reschedule-service";
import { userRepo } from "@/db/repositories/user-repo";
import { membershipRepo } from "@/db/repositories/membership-repo";
import { classRepo } from "@/db/repositories/class-repo";
import { bookingRepo } from "@/db/repositories/booking-repo";

describe("Reschedule Flow Integration Tests", () => {
  let db: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("validates and reschedules to another session with the same class name", async () => {
    const user = await userRepo.create(db, {
      name: "Rescheduler",
      email: "reschedule@test.com",
      passwordHash: "h",
    });

    const plan = await membershipRepo.createPlan(db, {
      name: "Plan",
      priceCents: 2000,
      durationDays: 30,
      classCredits: 5,
    });

    await membershipRepo.create(db, {
      userId: user.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 4,
    });

    const class1 = await classRepo.create(db, {
      name: "Vinyasa Yoga",
      room: "Studio A",
      capacity: 10,
      startsAt: new Date(Date.now() + 24 * 36e5).toISOString(),
      creditCost: 1,
    });

    const class2 = await classRepo.create(db, {
      name: "Vinyasa Yoga",
      room: "Studio A",
      capacity: 10,
      startsAt: new Date(Date.now() + 48 * 36e5).toISOString(),
      creditCost: 1,
    });

    const originalBooking = await bookingService.bookClass(db, user.id, class1.id);
    expect(originalBooking.status).toBe("booked");

    // Validate reschedule
    const validation = await rescheduleService.validateReschedule(
      db,
      user.id,
      originalBooking.id,
      class2.id,
    );
    expect(validation.valid).toBe(true);

    // Perform reschedule
    const result = await rescheduleService.rescheduleBooking(
      db,
      user.id,
      originalBooking.id,
      class2.id,
    );
    expect(result.ok).toBe(true);
    expect(result.newStatus).toBe("booked");

    // Verify original booking is cancelled and new booking is active
    const originalAfter = await bookingRepo.findById(db, originalBooking.id);
    expect(originalAfter?.status).toBe("cancelled");

    const newBooking = await bookingRepo.findById(db, result.newBooking.id);
    expect(newBooking?.status).toBe("booked");
    expect(newBooking?.classId).toBe(class2.id);

    // Verify history recorded
    const history = await rescheduleService.getHistory(db, user.id);
    expect(history.length).toBe(1);
    expect(history[0].fromClassName).toBe("Vinyasa Yoga");
  });

  it("rejects rescheduling to a class with a different name", async () => {
    const user = await userRepo.create(db, {
      name: "Rescheduler",
      email: "reschedule2@test.com",
      passwordHash: "h",
    });

    const plan = await membershipRepo.createPlan(db, {
      name: "Plan",
      priceCents: 2000,
      durationDays: 30,
      classCredits: 5,
    });

    await membershipRepo.create(db, {
      userId: user.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 4,
    });

    const yoga = await classRepo.create(db, {
      name: "Vinyasa Yoga",
      room: "Studio A",
      capacity: 10,
      startsAt: new Date(Date.now() + 24 * 36e5).toISOString(),
      creditCost: 1,
    });

    const boxing = await classRepo.create(db, {
      name: "Boxing Bootcamp",
      room: "Studio B",
      capacity: 10,
      startsAt: new Date(Date.now() + 48 * 36e5).toISOString(),
      creditCost: 1,
    });

    const originalBooking = await bookingService.bookClass(db, user.id, yoga.id);

    const validation = await rescheduleService.validateReschedule(
      db,
      user.id,
      originalBooking.id,
      boxing.id,
    );
    expect(validation.valid).toBe(false);
    expect(validation.reason).toContain("same name");
  });
});
