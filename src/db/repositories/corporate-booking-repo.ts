import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { corporateBookings, classes, companies, users, type CorporateBooking, type GymClass } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const corporateBookingRepo = {
  async findById(db: DbOrTx, id: number): Promise<CorporateBooking | undefined> {
    return db.select().from(corporateBookings).where(eq(corporateBookings.id, id)).get();
  },

  async findWithClass(
    db: DbOrTx,
    id: number,
  ): Promise<{ booking: CorporateBooking; cls: GymClass } | undefined> {
    return db
      .select({ booking: corporateBookings, cls: classes })
      .from(corporateBookings)
      .innerJoin(classes, eq(corporateBookings.classId, classes.id))
      .where(eq(corporateBookings.id, id))
      .get();
  },

  async findActiveForUserAndClass(
    db: DbOrTx,
    userId: number,
    classId: number,
  ): Promise<CorporateBooking | undefined> {
    return db
      .select()
      .from(corporateBookings)
      .where(
        and(
          eq(corporateBookings.classId, classId),
          eq(corporateBookings.userId, userId),
          inArray(corporateBookings.status, ["booked", "waitlisted"]),
        ),
      )
      .get();
  },

  async countBookedForClass(db: DbOrTx, classId: number): Promise<number> {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(corporateBookings)
      .where(
        and(
          eq(corporateBookings.classId, classId),
          eq(corporateBookings.status, "booked"),
        ),
      );
    return Number(count);
  },

  async create(
    db: DbOrTx,
    data: {
      classId: number;
      userId: number;
      companyId: number;
      status: "booked" | "waitlisted";
      creditsUsed: number;
    },
  ): Promise<CorporateBooking> {
    return db
      .insert(corporateBookings)
      .values({
        classId: data.classId,
        userId: data.userId,
        companyId: data.companyId,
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
  ): Promise<CorporateBooking | undefined> {
    return db
      .update(corporateBookings)
      .set({
        status,
        ...(extra.cancelledAt !== undefined ? { cancelledAt: extra.cancelledAt } : {}),
        ...(extra.creditsUsed !== undefined ? { creditsUsed: extra.creditsUsed } : {}),
      })
      .where(eq(corporateBookings.id, id))
      .returning()
      .get();
  },

  async findNextWaitlisted(db: DbOrTx, classId: number): Promise<CorporateBooking | undefined> {
    return db
      .select()
      .from(corporateBookings)
      .where(
        and(
          eq(corporateBookings.classId, classId),
          eq(corporateBookings.status, "waitlisted"),
        ),
      )
      .orderBy(asc(corporateBookings.bookedAt))
      .get();
  },

  async findUserBookings(db: DbOrTx, userId: number) {
    return db
      .select({
        id: corporateBookings.id,
        status: corporateBookings.status,
        creditsUsed: corporateBookings.creditsUsed,
        bookedAt: corporateBookings.bookedAt,
        classId: classes.id,
        className: classes.name,
        room: classes.room,
        startsAt: classes.startsAt,
        durationMin: classes.durationMin,
        cancelled: classes.cancelled,
        companyName: companies.name,
      })
      .from(corporateBookings)
      .innerJoin(classes, eq(corporateBookings.classId, classes.id))
      .innerJoin(companies, eq(corporateBookings.companyId, companies.id))
      .where(eq(corporateBookings.userId, userId))
      .orderBy(asc(classes.startsAt));
  },

  async getRoster(db: DbOrTx, classId: number) {
    return db
      .select({
        bookingId: corporateBookings.id,
        status: corporateBookings.status,
        memberId: users.id,
        memberName: users.name,
        memberEmail: users.email,
        bookedAt: corporateBookings.bookedAt,
        companyName: companies.name,
      })
      .from(corporateBookings)
      .innerJoin(users, eq(corporateBookings.userId, users.id))
      .innerJoin(companies, eq(corporateBookings.companyId, companies.id))
      .where(eq(corporateBookings.classId, classId))
      .orderBy(asc(corporateBookings.bookedAt));
  },
};
