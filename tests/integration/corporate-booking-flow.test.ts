import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb } from "../helpers/test-db";
import { corporateBookingService } from "@/server/services/corporate-booking-service";
import { companyService } from "@/server/services/company-service";
import { userRepo } from "@/db/repositories/user-repo";
import { classRepo } from "@/db/repositories/class-repo";
import { companyRepo } from "@/db/repositories/company-repo";
import { corporateBookingRepo } from "@/db/repositories/corporate-booking-repo";

describe("Corporate Booking Integration Tests", () => {
  let db: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("deducts credits from company pool when corporate member books a class", async () => {
    const user = await userRepo.create(db, {
      name: "Corp Employee",
      email: "employee@corp.com",
      passwordHash: "h",
    });

    const company = await companyService.createCompany(db, {
      name: "Acme Corp",
      contactEmail: "contact@acme.com",
      creditPoolBalance: 100,
    });

    await companyService.linkMember(db, company.id, user.id);

    const futureDate = new Date(Date.now() + 48 * 36e5).toISOString();
    const gymClass = await classRepo.create(db, {
      name: "Corporate Yoga",
      room: "Studio A",
      capacity: 10,
      startsAt: futureDate,
      creditCost: 2,
    });

    const booking = await corporateBookingService.bookClass(db, user.id, gymClass.id);
    expect(booking.status).toBe("booked");
    expect(booking.creditsUsed).toBe(2);

    const companyAfter = await companyRepo.findById(db, company.id);
    expect(companyAfter?.creditPoolBalance).toBe(98);
  });

  it("handles corporate 24h free cancellation window and refunds pool balance", async () => {
    const user1 = await userRepo.create(db, { name: "Emp 1", email: "e1@corp.com", passwordHash: "h" });
    const user2 = await userRepo.create(db, { name: "Emp 2", email: "e2@corp.com", passwordHash: "h" });

    const company = await companyService.createCompany(db, {
      name: "Acme Corp",
      contactEmail: "contact@acme.com",
      creditPoolBalance: 50,
    });

    await companyService.linkMember(db, company.id, user1.id);
    await companyService.linkMember(db, company.id, user2.id);

    // 48 hours away (> 24h corporate free cancellation window)
    const futureDate = new Date(Date.now() + 48 * 36e5).toISOString();
    const gymClass = await classRepo.create(db, {
      name: "Executive Spin",
      room: "Spin Room",
      capacity: 1,
      startsAt: futureDate,
      creditCost: 2,
    });

    const b1 = await corporateBookingService.bookClass(db, user1.id, gymClass.id);
    const b2 = await corporateBookingService.bookClass(db, user2.id, gymClass.id);

    expect(b1.status).toBe("booked");
    expect(b2.status).toBe("waitlisted");

    const cancelResult = await corporateBookingService.cancelBooking(db, user1.id, "member", b1.id);
    expect(cancelResult.ok).toBe(true);
    expect(cancelResult.refunded).toBe(true);

    const b2Updated = await corporateBookingRepo.findById(db, b2.id);
    expect(b2Updated?.status).toBe("booked");
    expect(b2Updated?.creditsUsed).toBe(2);
  });
});
