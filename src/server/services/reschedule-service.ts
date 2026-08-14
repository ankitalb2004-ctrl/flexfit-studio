import type { DbClient, DbOrTx } from "@/db/types";
import { bookingRepo } from "@/db/repositories/booking-repo";
import { classRepo } from "@/db/repositories/class-repo";
import { rescheduleRepo } from "@/db/repositories/reschedule-repo";
import {
  StudioPolicies,
  hoursUntil,
  isEligibleForReschedule,
} from "@/server/domain/policies";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/server/domain/errors";
import type { Booking } from "@/server/domain/types";

export const rescheduleService = {
  async validateReschedule(
    db: DbOrTx,
    userId: number,
    fromBookingId: number,
    toClassId: number,
  ): Promise<{ valid: boolean; reason?: string; targetIsFull?: boolean }> {
    const originalRow = await bookingRepo.findWithClass(db, fromBookingId);
    if (!originalRow) {
      return { valid: false, reason: "Booking not found." };
    }

    const { booking: originalBooking, cls: originalClass } = originalRow;

    if (originalBooking.userId !== userId) {
      return { valid: false, reason: "You cannot reschedule this booking." };
    }

    if (originalBooking.status !== "booked" && originalBooking.status !== "waitlisted") {
      return { valid: false, reason: "This booking is no longer active." };
    }

    if (!isEligibleForReschedule(originalClass.startsAt)) {
      return {
        valid: false,
        reason: `You can only reschedule up to ${StudioPolicies.FREE_RESCHEDULE_HOURS} hours before the class starts.`,
      };
    }

    const targetClass = await classRepo.findById(db, toClassId);
    if (!targetClass) {
      return { valid: false, reason: "Target class not found." };
    }

    if (targetClass.name !== originalClass.name) {
      return {
        valid: false,
        reason: "You can only reschedule to a class with the same name.",
      };
    }

    if (targetClass.id === originalClass.id) {
      return {
        valid: false,
        reason: "You are already booked for this class.",
      };
    }

    if (hoursUntil(targetClass.startsAt) <= 0) {
      return { valid: false, reason: "This class has already started." };
    }

    if (targetClass.cancelled) {
      return { valid: false, reason: "This class has been cancelled." };
    }

    const existingBooking = await bookingRepo.findActiveForUserAndClass(
      db,
      userId,
      targetClass.id,
    );
    if (existingBooking) {
      return {
        valid: false,
        reason: "You already have an active booking for this class.",
      };
    }

    const targetBookedCount = await bookingRepo.countBookedForClass(db, targetClass.id);
    const targetIsFull = targetBookedCount >= targetClass.capacity;

    return { valid: true, targetIsFull };
  },

  async rescheduleBooking(
    db: DbClient,
    userId: number,
    fromBookingId: number,
    toClassId: number,
  ): Promise<{
    ok: boolean;
    newBooking: Booking;
    newStatus: "booked" | "waitlisted";
  }> {
    return db.transaction(async (tx) => {
      const originalRow = await bookingRepo.findWithClass(tx, fromBookingId);
      if (!originalRow) {
        throw new NotFoundError("Booking not found.");
      }

      const { booking: originalBooking, cls: originalClass } = originalRow;

      if (originalBooking.userId !== userId) {
        throw new ForbiddenError("You cannot reschedule this booking.");
      }

      if (originalBooking.status !== "booked" && originalBooking.status !== "waitlisted") {
        throw new BadRequestError("This booking is no longer active.");
      }

      if (!isEligibleForReschedule(originalClass.startsAt)) {
        throw new BadRequestError(
          `You can only reschedule up to ${StudioPolicies.FREE_RESCHEDULE_HOURS} hours before the class starts.`,
        );
      }

      const targetClass = await classRepo.findById(tx, toClassId);
      if (!targetClass) {
        throw new NotFoundError("Target class not found.");
      }

      if (targetClass.name !== originalClass.name) {
        throw new BadRequestError("You can only reschedule to a class with the same name.");
      }

      if (targetClass.id === originalClass.id) {
        throw new BadRequestError("You are already booked for this class.");
      }

      if (hoursUntil(targetClass.startsAt) <= 0) {
        throw new BadRequestError("This class has already started.");
      }

      if (targetClass.cancelled) {
        throw new BadRequestError("This class has been cancelled.");
      }

      const existingBooking = await bookingRepo.findActiveForUserAndClass(
        tx,
        userId,
        targetClass.id,
      );
      if (existingBooking) {
        throw new ConflictError("You already have an active booking for this class.");
      }

      const targetBookedCount = await bookingRepo.countBookedForClass(tx, targetClass.id);
      const targetIsFull = targetBookedCount >= targetClass.capacity;

      // Create new booking preserving previous credit deduction
      const newBooking = await bookingRepo.create(tx, {
        classId: targetClass.id,
        userId,
        membershipId: originalBooking.membershipId,
        status: targetIsFull ? "waitlisted" : "booked",
        creditsUsed: originalBooking.creditsUsed,
      });

      // Cancel original booking
      await bookingRepo.updateStatus(tx, originalBooking.id, "cancelled", {
        cancelledAt: new Date().toISOString(),
      });

      // Record reschedule history
      await rescheduleRepo.create(tx, {
        userId,
        fromBookingId: originalBooking.id,
        toBookingId: newBooking.id,
        fromClassId: originalClass.id,
        toClassId: targetClass.id,
      });

      return {
        ok: true,
        newBooking,
        newStatus: targetIsFull ? "waitlisted" : "booked",
      };
    });
  },

  async getHistory(db: DbOrTx, userId: number) {
    return rescheduleRepo.findHistoryForUser(db, userId);
  },
};
