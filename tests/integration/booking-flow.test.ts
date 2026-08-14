import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb } from "../helpers/test-db";
import { bookingService } from "@/server/services/booking-service";
import { userRepo } from "@/db/repositories/user-repo";
import { membershipRepo } from "@/db/repositories/membership-repo";
import { classRepo } from "@/db/repositories/class-repo";
import { bookingRepo } from "@/db/repositories/booking-repo";

describe("Booking Flow Integration Tests", () => {
  let db: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("successfully books a class and deducts credit when member has active membership", async () => {
    const user = await userRepo.create(db, {
      name: "Alice Runner",
      email: "alice@test.com",
      passwordHash: "hash",
    });

    const plan = await membershipRepo.createPlan(db, {
      name: "10-Class Pack",
      priceCents: 5000,
      durationDays: 30,
      classCredits: 10,
    });

    const membership = await membershipRepo.create(db, {
      userId: user.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 5,
    });

    const futureDate = new Date(Date.now() + 48 * 36e5).toISOString();
    const gymClass = await classRepo.create(db, {
      name: "HIIT Blast",
      room: "Studio A",
      capacity: 10,
      startsAt: futureDate,
      creditCost: 1,
    });

    const booking = await bookingService.bookClass(db, user.id, gymClass.id);
    expect(booking.status).toBe("booked");
    expect(booking.creditsUsed).toBe(1);

    const updatedMembership = await membershipRepo.findById(db, membership.id);
    expect(updatedMembership?.creditsRemaining).toBe(4);
  });

  it("does not decrement credits for unlimited plan members (>= 999 credits)", async () => {
    const user = await userRepo.create(db, {
      name: "Bob Unlimited",
      email: "bob@test.com",
      passwordHash: "hash",
    });

    const plan = await membershipRepo.createPlan(db, {
      name: "Unlimited All-Access",
      priceCents: 15000,
      durationDays: 30,
      classCredits: 999,
    });

    const membership = await membershipRepo.create(db, {
      userId: user.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 999,
    });

    const futureDate = new Date(Date.now() + 48 * 36e5).toISOString();
    const gymClass = await classRepo.create(db, {
      name: "Yoga Flow",
      room: "Studio B",
      capacity: 10,
      startsAt: futureDate,
      creditCost: 1,
    });

    const booking = await bookingService.bookClass(db, user.id, gymClass.id);
    expect(booking.status).toBe("booked");

    const updatedMembership = await membershipRepo.findById(db, membership.id);
    expect(updatedMembership?.creditsRemaining).toBe(999);
  });

  it("places user on waitlist when class is full without charging credits", async () => {
    const user1 = await userRepo.create(db, { name: "User 1", email: "u1@test.com", passwordHash: "h" });
    const user2 = await userRepo.create(db, { name: "User 2", email: "u2@test.com", passwordHash: "h" });

    const plan = await membershipRepo.createPlan(db, {
      name: "Plan",
      priceCents: 1000,
      durationDays: 30,
      classCredits: 5,
    });

    await membershipRepo.create(db, {
      userId: user1.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 5,
    });

    const mem2 = await membershipRepo.create(db, {
      userId: user2.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 5,
    });

    const futureDate = new Date(Date.now() + 48 * 36e5).toISOString();
    const gymClass = await classRepo.create(db, {
      name: "Spin Max",
      room: "Spin Room",
      capacity: 1, // Only 1 spot!
      startsAt: futureDate,
      creditCost: 1,
    });

    const b1 = await bookingService.bookClass(db, user1.id, gymClass.id);
    expect(b1.status).toBe("booked");

    const b2 = await bookingService.bookClass(db, user2.id, gymClass.id);
    expect(b2.status).toBe("waitlisted");
    expect(b2.creditsUsed).toBe(0);

    const mem2After = await membershipRepo.findById(db, mem2.id);
    expect(mem2After?.creditsRemaining).toBe(5); // Credits untouched!
  });

  it("cancelling with >12h window refunds credit and promotes next waitlisted member", async () => {
    const user1 = await userRepo.create(db, { name: "User 1", email: "u1@test.com", passwordHash: "h" });
    const user2 = await userRepo.create(db, { name: "User 2", email: "u2@test.com", passwordHash: "h" });

    const plan = await membershipRepo.createPlan(db, {
      name: "Plan",
      priceCents: 1000,
      durationDays: 30,
      classCredits: 5,
    });

    const mem1 = await membershipRepo.create(db, {
      userId: user1.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 5,
    });

    const mem2 = await membershipRepo.create(db, {
      userId: user2.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 5,
    });

    // 24 hours in future (well over 12h free cancellation window)
    const futureDate = new Date(Date.now() + 24 * 36e5).toISOString();
    const gymClass = await classRepo.create(db, {
      name: "Pilates",
      room: "Studio A",
      capacity: 1,
      startsAt: futureDate,
      creditCost: 1,
    });

    const b1 = await bookingService.bookClass(db, user1.id, gymClass.id);
    const b2 = await bookingService.bookClass(db, user2.id, gymClass.id);

    expect(b1.status).toBe("booked");
    expect(b2.status).toBe("waitlisted");

    // Cancel b1
    const cancelResult = await bookingService.cancelBooking(db, user1.id, "member", b1.id);
    expect(cancelResult.ok).toBe(true);
    expect(cancelResult.refunded).toBe(true);

    // User 1 gets their credit back
    const mem1Updated = await membershipRepo.findById(db, mem1.id);
    expect(mem1Updated?.creditsRemaining).toBe(5);

    // User 2 was promoted to "booked" and charged 1 credit
    const b2Updated = await bookingRepo.findById(db, b2.id);
    expect(b2Updated?.status).toBe("booked");
    expect(b2Updated?.creditsUsed).toBe(1);

    const mem2Updated = await membershipRepo.findById(db, mem2.id);
    expect(mem2Updated?.creditsRemaining).toBe(4);
  });

  it("cancelling with <12h window forfeits credit but still promotes waitlisted member", async () => {
    const user1 = await userRepo.create(db, { name: "User 1", email: "u1@test.com", passwordHash: "h" });
    const user2 = await userRepo.create(db, { name: "User 2", email: "u2@test.com", passwordHash: "h" });

    const plan = await membershipRepo.createPlan(db, {
      name: "Plan",
      priceCents: 1000,
      durationDays: 30,
      classCredits: 5,
    });

    const mem1 = await membershipRepo.create(db, {
      userId: user1.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 5,
    });

    const mem2 = await membershipRepo.create(db, {
      userId: user2.id,
      planId: plan.id,
      startDate: "2026-01-01",
      endDate: "2030-01-01",
      creditsRemaining: 5,
    });

    // 6 hours in future (< 12h cancellation threshold)
    const futureDate = new Date(Date.now() + 6 * 36e5).toISOString();
    const gymClass = await classRepo.create(db, {
      name: "Pilates Late",
      room: "Studio A",
      capacity: 1,
      startsAt: futureDate,
      creditCost: 1,
    });

    const b1 = await bookingService.bookClass(db, user1.id, gymClass.id);
    const b2 = await bookingService.bookClass(db, user2.id, gymClass.id);

    // Cancel b1
    const cancelResult = await bookingService.cancelBooking(db, user1.id, "member", b1.id);
    expect(cancelResult.ok).toBe(true);
    expect(cancelResult.refunded).toBe(false); // Forfeited!

    // User 1 does NOT get their credit back (was 5, booked to 4, forfeited stays 4)
    const mem1Updated = await membershipRepo.findById(db, mem1.id);
    expect(mem1Updated?.creditsRemaining).toBe(4);

    // User 2 was still promoted
    const b2Updated = await bookingRepo.findById(db, b2.id);
    expect(b2Updated?.status).toBe("booked");
  });
});
