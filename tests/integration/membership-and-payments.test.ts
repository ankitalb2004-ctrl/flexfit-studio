import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb } from "../helpers/test-db";
import { membershipService } from "@/server/services/membership-service";
import { paymentService } from "@/server/services/payment-service";
import { userRepo } from "@/db/repositories/user-repo";
import { membershipRepo } from "@/db/repositories/membership-repo";
import { paymentRepo } from "@/db/repositories/payment-repo";

describe("Membership and Payments Integration Tests", () => {
  let db: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("subscribing to a plan creates active membership and paid payment record", async () => {
    const user = await userRepo.create(db, {
      name: "Subscriber",
      email: "sub@test.com",
      passwordHash: "h",
    });

    const plan = await membershipService.createPlan(db, {
      name: "Monthly 8-Pack",
      priceCents: 8000,
      durationDays: 30,
      classCredits: 8,
    });

    const membership = await membershipService.subscribePlan(
      db,
      user.id,
      plan.id,
      "card",
    );

    expect(membership.status).toBe("active");
    expect(membership.creditsRemaining).toBe(8);

    const payments = await paymentService.getMyPayments(db, user.id);
    expect(payments.length).toBe(1);
    expect(payments[0].amountCents).toBe(8000);
    expect(payments[0].status).toBe("paid");
    expect(payments[0].planName).toBe("Monthly 8-Pack");
  });

  it("refunding a payment cancels the associated membership", async () => {
    const user = await userRepo.create(db, {
      name: "Refund Member",
      email: "ref@test.com",
      passwordHash: "h",
    });

    const plan = await membershipService.createPlan(db, {
      name: "Single Month",
      priceCents: 5000,
      durationDays: 30,
      classCredits: 5,
    });

    const membership = await membershipService.subscribePlan(
      db,
      user.id,
      plan.id,
      "card",
    );

    const payments = await paymentService.getMyPayments(db, user.id);
    expect(payments.length).toBe(1);
    const paymentId = payments[0].id;

    // Refund payment
    const refunded = await paymentService.refundPayment(db, paymentId);
    expect(refunded.status).toBe("refunded");

    // Membership should now be cancelled
    const msAfter = await membershipRepo.findById(db, membership.id);
    expect(msAfter?.status).toBe("cancelled");
  });
});
