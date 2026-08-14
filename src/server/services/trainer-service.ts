import type { DbOrTx } from "@/db/types";
import { trainerRepo } from "@/db/repositories/trainer-repo";
import { classRepo } from "@/db/repositories/class-repo";
import { ForbiddenError } from "@/server/domain/errors";
import type { TrainerAvailability, UserRole } from "@/server/domain/types";

export const trainerService = {
  async getUpcomingClasses(db: DbOrTx, trainerId: number, role: UserRole) {
    if (role !== "trainer") {
      throw new ForbiddenError("Only trainers can access this.");
    }
    const nowIso = new Date().toISOString();
    return trainerRepo.findUpcomingClasses(db, trainerId, nowIso);
  },

  async getAvailability(db: DbOrTx, trainerId: number, role: UserRole): Promise<TrainerAvailability[]> {
    if (role !== "trainer") {
      throw new ForbiddenError("Only trainers can access this.");
    }
    return trainerRepo.findAvailability(db, trainerId);
  },

  async setAvailability(
    db: DbOrTx,
    trainerId: number,
    role: UserRole,
    data: {
      dayOfWeek: number;
      startTime: string;
      endTime: string;
    },
  ): Promise<TrainerAvailability> {
    if (role !== "trainer") {
      throw new ForbiddenError("Only trainers can access this.");
    }

    return trainerRepo.setAvailability(db, {
      trainerId,
      dayOfWeek: data.dayOfWeek,
      startTime: data.startTime,
      endTime: data.endTime,
    });
  },

  async removeAvailability(
    db: DbOrTx,
    trainerId: number,
    role: UserRole,
    dayOfWeek: number,
  ): Promise<{ success: boolean }> {
    if (role !== "trainer") {
      throw new ForbiddenError("Only trainers can access this.");
    }

    await trainerRepo.removeAvailability(db, trainerId, dayOfWeek);
    return { success: true };
  },

  async checkAvailability(
    db: DbOrTx,
    userRole: UserRole,
    data: {
      trainerId: number;
      startsAt: string;
      durationMin: number;
    },
  ): Promise<{ available: boolean; reason?: string }> {
    if (userRole !== "trainer" && userRole !== "admin") {
      throw new ForbiddenError("Staff only.");
    }

    const classStart = new Date(data.startsAt);
    const classEnd = new Date(classStart.getTime() + data.durationMin * 60000);

    const dayOfWeek = classStart.getUTCDay();
    const startTimeStr =
      String(classStart.getUTCHours()).padStart(2, "0") +
      ":" +
      String(classStart.getUTCMinutes()).padStart(2, "0");
    const endTimeStr =
      String(classEnd.getUTCHours()).padStart(2, "0") +
      ":" +
      String(classEnd.getUTCMinutes()).padStart(2, "0");

    const availability = await trainerRepo.findAvailabilityForDay(
      db,
      data.trainerId,
      dayOfWeek,
    );

    if (!availability) {
      return { available: false, reason: "No availability set for this day" };
    }

    const isWithinAvailability =
      startTimeStr >= availability.startTime && endTimeStr <= availability.endTime;

    if (!isWithinAvailability) {
      return { available: false, reason: "Outside availability hours" };
    }

    const conflictingClasses = await classRepo.findConflictingForTrainer(
      db,
      data.trainerId,
      classStart,
      classEnd,
    );

    for (const cls of conflictingClasses) {
      const existStart = new Date(cls.startsAt);
      const existEnd = new Date(existStart.getTime() + cls.durationMin * 60000);

      if (classStart < existEnd && classEnd > existStart) {
        return {
          available: false,
          reason: "Trainer already has a class at this time",
        };
      }
    }

    return { available: true };
  },
};
