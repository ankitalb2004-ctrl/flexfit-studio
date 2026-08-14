import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb } from "../helpers/test-db";
import { trainerService } from "@/server/services/trainer-service";
import { attendanceService } from "@/server/services/attendance-service";
import { bookingService } from "@/server/services/booking-service";
import { userRepo } from "@/db/repositories/user-repo";
import { classRepo } from "@/db/repositories/class-repo";
import { membershipRepo } from "@/db/repositories/membership-repo";

describe("Trainer and Attendance Integration Tests", () => {
  let db: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("checks trainer availability and detects scheduling conflicts", async () => {
    const trainer = await userRepo.create(db, {
      name: "Trainer Arjun",
      email: "arjun@trainer.com",
      passwordHash: "h",
      role: "trainer",
    });

    // Set Monday (day 1) availability from 08:00 to 18:00
    await trainerService.setAvailability(db, trainer.id, "trainer", {
      dayOfWeek: 1,
      startTime: "08:00",
      endTime: "18:00",
    });

    // Check availability on Monday 10:00 UTC (within range)
    const check1 = await trainerService.checkAvailability(db, "trainer", {
      trainerId: trainer.id,
      startsAt: "2026-08-17T10:00:00Z", // Monday
      durationMin: 60,
    });
    expect(check1.available).toBe(true);

    // Create a class on Monday 10:00 UTC with this trainer
    await classRepo.create(db, {
      name: "Morning Yoga",
      room: "Studio A",
      capacity: 10,
      startsAt: "2026-08-17T10:00:00Z",
      durationMin: 60,
      trainerId: trainer.id,
    });

    // Now check availability during an overlapping class (10:30 to 11:30)
    const checkConflict = await trainerService.checkAvailability(db, "trainer", {
      trainerId: trainer.id,
      startsAt: "2026-08-17T10:30:00Z",
      durationMin: 60,
    });
    expect(checkConflict.available).toBe(false);
    expect(checkConflict.reason).toContain("already has a class");
  });

  it("kiosk lookup and attendance check-in", async () => {
    const member = await userRepo.create(db, {
      name: "Kiosk User",
      email: "kiosk@user.com",
      phone: "555-1234",
      passwordHash: "h",
    });

    const plan = await membershipRepo.createPlan(db, {
      name: "Plan",
      priceCents: 1000,
      durationDays: 30,
      classCredits: 5,
    });

    await membershipRepo.create(db, {
      userId: member.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 5,
    });

    // Class starting in 1 hour
    const startsAt = new Date(Date.now() + 36e5).toISOString();
    const gymClass = await classRepo.create(db, {
      name: "Kiosk Express",
      room: "Studio A",
      capacity: 10,
      startsAt,
      creditCost: 1,
    });

    const booking = await bookingService.bookClass(db, member.id, gymClass.id);

    // Lookup by phone
    const found = await attendanceService.lookupMemberForKiosk(db, "555-1234");
    expect(found.id).toBe(member.id);

    // Check-in via kiosk
    const checkinResult = await bookingService.markAttended(db, booking.id, "kiosk");
    expect(checkinResult.ok).toBe(true);

    const count = await bookingService.getCheckinCountForClass(db, gymClass.id);
    expect(count.count).toBe(1);
  });
});
