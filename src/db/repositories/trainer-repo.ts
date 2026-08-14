import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { trainerAvailability, classes, users, bookings, type TrainerAvailability } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const trainerRepo = {
  async findUpcomingClasses(db: DbOrTx, trainerId: number, nowIso: string) {
    return db
      .select({
        id: classes.id,
        name: classes.name,
        room: classes.room,
        startsAt: classes.startsAt,
        durationMin: classes.durationMin,
        cancelled: classes.cancelled,
      })
      .from(classes)
      .where(
        and(
          eq(classes.trainerId, trainerId),
          gte(classes.startsAt, nowIso),
          eq(classes.cancelled, false),
        ),
      )
      .orderBy(classes.startsAt);
  },

  async findAvailability(db: DbOrTx, trainerId: number): Promise<TrainerAvailability[]> {
    return db
      .select()
      .from(trainerAvailability)
      .where(eq(trainerAvailability.trainerId, trainerId))
      .orderBy(trainerAvailability.dayOfWeek);
  },

  async findAvailabilityForDay(
    db: DbOrTx,
    trainerId: number,
    dayOfWeek: number,
  ): Promise<TrainerAvailability | undefined> {
    return db
      .select()
      .from(trainerAvailability)
      .where(
        and(
          eq(trainerAvailability.trainerId, trainerId),
          eq(trainerAvailability.dayOfWeek, dayOfWeek),
        ),
      )
      .get();
  },

  async setAvailability(
    db: DbOrTx,
    data: {
      trainerId: number;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
    },
  ): Promise<TrainerAvailability> {
    const existing = await this.findAvailabilityForDay(db, data.trainerId, data.dayOfWeek);

    if (existing) {
      return db
        .update(trainerAvailability)
        .set({
          startTime: data.startTime,
          endTime: data.endTime,
        })
        .where(eq(trainerAvailability.id, existing.id))
        .returning()
        .get();
    } else {
      return db
        .insert(trainerAvailability)
        .values(data)
        .returning()
        .get();
    }
  },

  async removeAvailability(db: DbOrTx, trainerId: number, dayOfWeek: number): Promise<void> {
    const existing = await this.findAvailabilityForDay(db, trainerId, dayOfWeek);
    if (existing) {
      await db
        .delete(trainerAvailability)
        .where(eq(trainerAvailability.id, existing.id));
    }
  },

  async getTopTrainers(db: DbOrTx, startIsoDate: string, limit = 10) {
    const rows = await db
      .select({
        trainerId: classes.trainerId,
        trainerName: users.name,
        classCount: sql<number>`count(distinct ${bookings.classId})`,
        attendedCount: sql<number>`count(${bookings.id})`,
      })
      .from(bookings)
      .innerJoin(classes, eq(bookings.classId, classes.id))
      .innerJoin(users, eq(classes.trainerId, users.id))
      .where(
        and(
          eq(bookings.status, "attended"),
          sql`date(${classes.startsAt}) >= ${startIsoDate}`,
        ),
      )
      .groupBy(classes.trainerId, users.name)
      .orderBy(sql`count(${bookings.id}) DESC`)
      .limit(limit);

    return rows.map((r) => ({
      trainerId: r.trainerId,
      trainerName: r.trainerName,
      classCount: Number(r.classCount),
      attendedCount: Number(r.attendedCount),
    }));
  },

  async getNoShows(db: DbOrTx, startIsoDate: string) {
    const rows = await db
      .select({
        bookingId: bookings.id,
        memberId: users.id,
        memberName: users.name,
        memberEmail: users.email,
        className: classes.name,
        classDate: classes.startsAt,
        trainerId: classes.trainerId,
      })
      .from(bookings)
      .innerJoin(classes, eq(bookings.classId, classes.id))
      .innerJoin(users, eq(bookings.userId, users.id))
      .where(
        and(
          eq(bookings.status, "no_show"),
          sql`date(${classes.startsAt}) >= ${startIsoDate}`,
        ),
      )
      .orderBy(sql`${classes.startsAt} DESC`);

    const trainerIds = [...new Set(rows.map((r) => r.trainerId).filter((id): id is number => id != null))];
    const trainers = new Map<number, string>();

    if (trainerIds.length > 0) {
      const trainerRows = await db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, trainerIds));

      trainerRows.forEach((t) => {
        trainers.set(t.id, t.name);
      });
    }

    return rows.map((r) => ({
      bookingId: r.bookingId,
      memberId: r.memberId,
      memberName: r.memberName,
      memberEmail: r.memberEmail,
      className: r.className,
      classDate: r.classDate,
      trainerId: r.trainerId,
      trainerName: r.trainerId ? trainers.get(r.trainerId) : undefined,
    }));
  },
};
