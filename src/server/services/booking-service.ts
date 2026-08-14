import type { DbClient, DbOrTx } from "@/db/types";
import { bookingRepo } from "@/db/repositories/booking-repo";
import { classRepo } from "@/db/repositories/class-repo";
import { membershipRepo } from "@/db/repositories/membership-repo";
import { checkinRepo } from "@/db/repositories/checkin-repo";
import {
  StudioPolicies,
  hoursUntil,
  isEligibleForFreeCancellation,
  isUnlimitedCredits,
} from "@/server/domain/policies";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/server/domain/errors";
import type { Booking, CheckinSource, UserRole } from "@/server/domain/types";

export const bookingService = {
  async getMyBookings(
    db: DbOrTx,
    userId: number,
    includePast = false,
  ) {
    const rows = await bookingRepo.findUserBookings(db, userId);
    const now = new Date();
    return rows.filter((r) => (includePast ? true : new Date(r.startsAt) >= now));
  },

  async bookClass(
    db: DbClient,
    userId: number,
    classId: number,
  ): Promise<Booking> {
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

      const existing = await bookingRepo.findActiveForUserAndClass(tx, userId, cls.id);
      if (existing) {
        throw new ConflictError("You are already on the list for this class.");
      }

      const membership = await membershipRepo.findActiveForUser(tx, userId);
      if (!membership) {
        throw new ForbiddenError("An active membership is required to book classes.");
      }

      const unlimited = isUnlimitedCredits(membership.creditsRemaining);
      if (!unlimited && membership.creditsRemaining < cls.creditCost) {
        throw new ForbiddenError("Not enough class credits remaining.");
      }

      const bookedCount = await bookingRepo.countBookedForClass(tx, cls.id);
      const isFull = bookedCount >= cls.capacity;

      const created = await bookingRepo.create(tx, {
        classId: cls.id,
        userId,
        membershipId: membership.id,
        status: isFull ? "waitlisted" : "booked",
        creditsUsed: isFull ? 0 : cls.creditCost,
      });

      if (!isFull && !unlimited) {
        await membershipRepo.updateCredits(
          tx,
          membership.id,
          membership.creditsRemaining - cls.creditCost,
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
      const row = await bookingRepo.findWithClass(tx, bookingId);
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
        isEligibleForFreeCancellation(row.cls.startsAt, StudioPolicies.FREE_CANCELLATION_HOURS) &&
        row.booking.creditsUsed > 0;

      await bookingRepo.updateStatus(tx, row.booking.id, "cancelled", {
        cancelledAt: new Date().toISOString(),
      });

      if (refundable && row.booking.membershipId) {
        const ms = await membershipRepo.findById(tx, row.booking.membershipId);
        if (ms && !isUnlimitedCredits(ms.creditsRemaining)) {
          await membershipRepo.updateCredits(
            tx,
            ms.id,
            ms.creditsRemaining + row.booking.creditsUsed,
          );
        }
      }

      // Freeing a confirmed spot promotes the member who has waited longest.
      if (row.booking.status === "booked") {
        const next = await bookingRepo.findNextWaitlisted(tx, row.cls.id);
        if (next) {
          await bookingRepo.updateStatus(tx, next.id, "booked", {
            creditsUsed: row.cls.creditCost,
          });

          if (next.membershipId) {
            const ms = await membershipRepo.findById(tx, next.membershipId);
            if (ms && !isUnlimitedCredits(ms.creditsRemaining)) {
              await membershipRepo.updateCredits(
                tx,
                ms.id,
                Math.max(0, ms.creditsRemaining - row.cls.creditCost),
              );
            }
          }
        }
      }

      return { ok: true, refunded: refundable };
    });
  },

  async markAttended(
    db: DbOrTx,
    bookingId: number,
    source: CheckinSource = "front_desk",
  ): Promise<{ ok: boolean }> {
    const booking = await bookingRepo.findById(db, bookingId);
    if (!booking) {
      throw new NotFoundError("Booking not found.");
    }
    if (booking.status !== "booked") {
      throw new BadRequestError("Only confirmed bookings can be checked in.");
    }

    await bookingRepo.updateStatus(db, booking.id, "attended");
    await checkinRepo.create(db, {
      userId: booking.userId,
      bookingId: booking.id,
      source,
    });

    return { ok: true };
  },

  async getRoster(db: DbOrTx, classId: number) {
    return classRepo.getRoster(db, classId);
  },

  async getUpcomingForMember(
    db: DbOrTx,
    userId: number,
    hoursAhead: number = StudioPolicies.KIOSK_LOOKAHEAD_HOURS,
  ) {
    const now = new Date().toISOString();
    const futureTime = new Date(Date.now() + hoursAhead * 36e5).toISOString();
    return bookingRepo.findUpcomingForMember(db, userId, now, futureTime);
  },

  async getCheckinCountForClass(db: DbOrTx, classId: number): Promise<{ count: number }> {
    const count = await checkinRepo.countForClass(db, classId);
    return { count };
  },

  async getWaitlistedBookings(db: DbOrTx, userId: number) {
    const waitlistedBookings = await bookingRepo.findWaitlistedForUser(db, userId);

    const result = await Promise.all(
      waitlistedBookings.map(async (wb) => {
        const position = await bookingRepo.countWaitlistBefore(db, wb.classId, wb.bookedAt);
        return {
          ...wb,
          position: position + 1,
        };
      }),
    );

    return result;
  },
};
