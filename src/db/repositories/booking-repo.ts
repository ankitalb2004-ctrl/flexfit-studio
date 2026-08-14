import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { bookings, classes, users, type Booking, type GymClass } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const bookingRepo = {
  async findById(db: DbOrTx, id: number): Promise<Booking | undefined> {
    return db.select().from(bookings).where(eq(bookings.id, id)).get();
  },

  async findWithClass(db: DbOrTx, id: number): Promise<{ booking: Booking; cls: GymClass } | undefined> {
    return db
      .select({ booking: bookings, cls: classes })
      .from(bookings)
      .innerJoin(classes, eq(bookings.classId, classes.id))
      .where(eq(bookings.id, id))
      .get();
  },

  async findActiveForUserAndClass(
    db: DbOrTx,
    userId: number,
    classId: number,
  ): Promise<Booking | undefined> {
    return db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.classId, classId),
          eq(bookings.userId, userId),
          inArray(bookings.status, ["booked", "waitlisted"]),
        ),
      )
      .get();
  },

  async countBookedForClass(db: DbOrTx, classId: number): Promise<number> {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(bookings)
      .where(and(eq(bookings.classId, classId), eq(bookings.status, "booked")));
    return Number(count);
  },

  async countAttendedForUser(db: DbOrTx, userId: number): Promise<number> {
    const [{ attended }] = await db
      .select({ attended: sql<number>`count(*)` })
      .from(bookings)
      .where(and(eq(bookings.userId, userId), eq(bookings.status, "attended")));
    return Number(attended);
  },

  async create(
    db: DbOrTx,
    data: {
      classId: number;
      userId: number;
      membershipId?: number | null;
      status: "booked" | "waitlisted";
      creditsUsed: number;
    },
  ): Promise<Booking> {
    return db
      .insert(bookings)
      .values({
        classId: data.classId,
        userId: data.userId,
        membershipId: data.membershipId ?? null,
        status: data.status,
        creditsUsed: data.creditsUsed,
      })
      .returning()
      .get();
  },

  async updateStatus(
    db: DbOrTx,
    id: number,
    status: "booked" | "cancelled" | "attended" | "no_show" | "waitlisted",
    extra: { cancelledAt?: string | null; creditsUsed?: number } = {},
  ): Promise<Booking | undefined> {
    return db
      .update(bookings)
      .set({
        status,
        ...(extra.cancelledAt !== undefined ? { cancelledAt: extra.cancelledAt } : {}),
        ...(extra.creditsUsed !== undefined ? { creditsUsed: extra.creditsUsed } : {}),
      })
      .where(eq(bookings.id, id))
      .returning()
      .get();
  },

  async findNextWaitlisted(db: DbOrTx, classId: number): Promise<Booking | undefined> {
    return db
      .select()
      .from(bookings)
      .where(and(eq(bookings.classId, classId), eq(bookings.status, "waitlisted")))
      .orderBy(asc(bookings.bookedAt))
      .get();
  },

  async findUserBookings(db: DbOrTx, userId: number) {
    return db
      .select({
        id: bookings.id,
        status: bookings.status,
        creditsUsed: bookings.creditsUsed,
        bookedAt: bookings.bookedAt,
        classId: classes.id,
        className: classes.name,
        room: classes.room,
        startsAt: classes.startsAt,
        durationMin: classes.durationMin,
        cancelled: classes.cancelled,
      })
      .from(bookings)
      .innerJoin(classes, eq(bookings.classId, classes.id))
      .where(eq(bookings.userId, userId))
      .orderBy(asc(classes.startsAt));
  },

  async findUpcomingForMember(
    db: DbOrTx,
    userId: number,
    now: string,
    futureTime: string,
  ) {
    return db
      .select({
        bookingId: bookings.id,
        bookingStatus: bookings.status,
        classId: classes.id,
        className: classes.name,
        room: classes.room,
        startsAt: classes.startsAt,
        durationMin: classes.durationMin,
        capacity: classes.capacity,
        trainerId: classes.trainerId,
        trainerName: users.name,
      })
      .from(bookings)
      .innerJoin(classes, eq(bookings.classId, classes.id))
      .leftJoin(users, eq(classes.trainerId, users.id))
      .where(
        and(
          eq(bookings.userId, userId),
          eq(bookings.status, "booked"),
          sql`${classes.startsAt} >= ${now}`,
          sql`${classes.startsAt} <= ${futureTime}`,
          eq(classes.cancelled, false),
        ),
      )
      .orderBy(classes.startsAt);
  },

  async findWaitlistedForUser(db: DbOrTx, userId: number) {
    const rows = await db
      .select({
        bookingId: bookings.id,
        classId: classes.id,
        className: classes.name,
        room: classes.room,
        startsAt: classes.startsAt,
        durationMin: classes.durationMin,
        capacity: classes.capacity,
        bookedAt: bookings.bookedAt,
      })
      .from(bookings)
      .innerJoin(classes, eq(bookings.classId, classes.id))
      .where(
        and(
          eq(bookings.userId, userId),
          eq(bookings.status, "waitlisted"),
        ),
      )
      .orderBy(asc(classes.startsAt));

    return rows;
  },

  async countWaitlistBefore(db: DbOrTx, classId: number, bookedAt: string): Promise<number> {
    const [{ position }] = await db
      .select({ position: sql<number>`count(*)` })
      .from(bookings)
      .where(
        and(
          eq(bookings.classId, classId),
          eq(bookings.status, "waitlisted"),
          sql`${bookings.bookedAt} < ${bookedAt}`,
        ),
      );
    return Number(position);
  },

  async cancelAllForClass(db: DbOrTx, classId: number): Promise<void> {
    await db
      .update(bookings)
      .set({ status: "cancelled", cancelledAt: new Date().toISOString() })
      .where(and(eq(bookings.classId, classId), eq(bookings.status, "booked")));
  },
};
