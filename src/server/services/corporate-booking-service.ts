import type { DbClient, DbOrTx } from "@/db/types";
import { corporateBookingRepo } from "@/db/repositories/corporate-booking-repo";
import { classRepo } from "@/db/repositories/class-repo";
import { companyRepo } from "@/db/repositories/company-repo";
import { checkinRepo } from "@/db/repositories/checkin-repo";
import {
  StudioPolicies,
  hoursUntil,
  isEligibleForFreeCancellation,
} from "@/server/domain/policies";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/server/domain/errors";
import type { CorporateBooking, CheckinSource, UserRole } from "@/server/domain/types";

export const corporateBookingService = {
  async getMyBookings(
    db: DbOrTx,
    userId: number,
    includePast = false,
  ) {
    const rows = await corporateBookingRepo.findUserBookings(db, userId);
    const now = new Date();
    return rows.filter((r) => (includePast ? true : new Date(r.startsAt) >= now));
  },

  async bookClass(
    db: DbClient,
    userId: number,
    classId: number,
  ): Promise<CorporateBooking> {
    return db.transaction(async (tx) => {
      const cls = await classRepo.findById(tx, classId);
      if (!cls) {
        throw new NotFoundError("Class not found.");
      }
      if (cls.cancelled) {
        throw new BadRequestError("This class has been cancelled.");
      }
      if (hoursUntil(cls.startsAt) <= 0) {
        throw new BadRequestError("This class has already started.");
      }

      const existing = await corporateBookingRepo.findActiveForUserAndClass(tx, userId, cls.id);
      if (existing) {
        throw new ConflictError("You are already on the list for this class.");
      }

      const companyRow = await companyRepo.findCompanyForMember(tx, userId);
      if (!companyRow) {
        throw new ForbiddenError("You are not linked to an active company.");
      }

      const company = companyRow.companies;
      if (company.creditPoolBalance < cls.creditCost) {
        throw new ForbiddenError("Your company does not have enough credits.");
      }

      const bookedCount = await corporateBookingRepo.countBookedForClass(tx, cls.id);
      const isFull = bookedCount >= cls.capacity;

      const created = await corporateBookingRepo.create(tx, {
        classId: cls.id,
        userId,
        companyId: company.id,
        status: isFull ? "waitlisted" : "booked",
        creditsUsed: isFull ? 0 : cls.creditCost,
      });

      if (!isFull) {
        await companyRepo.updateBalance(
          tx,
          company.id,
          company.creditPoolBalance - cls.creditCost,
        );
      }

      return created;
    });
  },

  async cancelBooking(
    db: DbClient,
    userId: number,
    role: UserRole,
    bookingId: number,
  ): Promise<{ ok: boolean; refunded: boolean }> {
    return db.transaction(async (tx) => {
      const row = await corporateBookingRepo.findWithClass(tx, bookingId);
      if (!row) {
        throw new NotFoundError("Booking not found.");
      }

      const isOwner = row.booking.userId === userId;
      const isStaff = role === "admin" || role === "trainer";
      if (!isOwner && !isStaff) {
        throw new ForbiddenError("You cannot cancel this booking.");
      }

      if (row.booking.status !== "booked" && row.booking.status !== "waitlisted") {
        throw new BadRequestError("This booking is no longer active.");
      }

      const refundable =
        isEligibleForFreeCancellation(
          row.cls.startsAt,
          StudioPolicies.CORPORATE_FREE_CANCELLATION_HOURS,
        ) && row.booking.creditsUsed > 0;

      await corporateBookingRepo.updateStatus(tx, row.booking.id, "cancelled", {
        cancelledAt: new Date().toISOString(),
      });

      if (refundable) {
        const company = await companyRepo.findById(tx, row.booking.companyId);
        if (company) {
          await companyRepo.updateBalance(
            tx,
            company.id,
            company.creditPoolBalance + row.booking.creditsUsed,
          );
        }
      }

      // Freeing a confirmed spot promotes the member who has waited longest.
      if (row.booking.status === "booked") {
        const next = await corporateBookingRepo.findNextWaitlisted(tx, row.cls.id);
        if (next) {
          await corporateBookingRepo.updateStatus(tx, next.id, "booked", {
            creditsUsed: row.cls.creditCost,
          });

          const company = await companyRepo.findById(tx, next.companyId);
          if (company && company.creditPoolBalance >= row.cls.creditCost) {
            await companyRepo.updateBalance(
              tx,
              company.id,
              Math.max(0, company.creditPoolBalance - row.cls.creditCost),
            );
          }
        }
      }

      return { ok: true, refunded: refundable };
    });
  },

  async markAttended(
    db: DbOrTx,
    bookingId: number,
    _source: CheckinSource = "front_desk",
  ): Promise<{ ok: boolean }> {
    const booking = await corporateBookingRepo.findById(db, bookingId);
    if (!booking) {
      throw new NotFoundError("Booking not found.");
    }
    if (booking.status !== "booked") {
      throw new BadRequestError("Only confirmed bookings can be checked in.");
    }

    await corporateBookingRepo.updateStatus(db, booking.id, "attended");
    await checkinRepo.create(db, {
      userId: booking.userId,
      bookingId: null, // Corporate checkin passes null bookingId per original schema behavior
    });

    return { ok: true };
  },

  async getRoster(db: DbOrTx, classId: number) {
    return corporateBookingRepo.getRoster(db, classId);
  },
};
