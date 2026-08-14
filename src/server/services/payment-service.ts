import type { DbClient, DbOrTx } from "@/db/types";
import { paymentRepo } from "@/db/repositories/payment-repo";
import { membershipRepo } from "@/db/repositories/membership-repo";
import { BadRequestError, NotFoundError } from "@/server/domain/errors";
import type { Payment } from "@/server/domain/types";

export const paymentService = {
  async getMyPayments(db: DbOrTx, userId: number) {
    return paymentRepo.findUserPayments(db, userId);
  },

  async getAllPayments(db: DbOrTx, limit = 100) {
    return paymentRepo.findAll(db, limit);
  },

  async markPaid(db: DbOrTx, paymentId: number): Promise<Payment> {
    const row = await paymentRepo.findById(db, paymentId);
    if (!row) {
      throw new NotFoundError("Payment not found.");
    }
    if (row.status === "refunded") {
      throw new BadRequestError("Refunded payments cannot be marked paid.");
    }

    const updated = await paymentRepo.updateStatus(db, paymentId, "paid");
    if (!updated) {
      throw new NotFoundError("Payment not found.");
    }
    return updated;
  },

  async refundPayment(db: DbClient, paymentId: number): Promise<Payment> {
    return db.transaction(async (tx) => {
      const row = await paymentRepo.findById(tx, paymentId);
      if (!row) {
        throw new NotFoundError("Payment not found.");
      }
      if (row.status !== "paid") {
        throw new BadRequestError("Only paid payments can be refunded.");
      }

      const updated = await paymentRepo.updateStatus(tx, paymentId, "refunded");
      if (!updated) {
        throw new NotFoundError("Payment not found.");
      }

      if (row.membershipId) {
        await membershipRepo.updateStatus(tx, row.membershipId, "cancelled");
      }

      return updated;
    });
  },
};
