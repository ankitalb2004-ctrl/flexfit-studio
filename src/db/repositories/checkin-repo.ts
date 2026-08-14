import { eq, sql } from "drizzle-orm";
import { checkins, bookings, type Checkin } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const checkinRepo = {
  async create(
    db: DbOrTx,
    data: {
      userId: number;
      bookingId?: number | null;
      source?: "front_desk" | "kiosk" | "app";
    },
  ): Promise<Checkin> {
    return db
      .insert(checkins)
      .values({
        userId: data.userId,
        bookingId: data.bookingId ?? null,
        source: data.source ?? "front_desk",
      })
      .returning()
      .get();
  },

  async countForClass(db: DbOrTx, classId: number): Promise<number> {
    const [result] = await db
      .select({ count: sql<number>`count(*)` })
      .from(checkins)
      .innerJoin(bookings, eq(checkins.bookingId, bookings.id))
      .where(eq(bookings.classId, classId));

    return Number(result?.count ?? 0);
  },

  async getCheckinsPerDay(db: DbOrTx, startIsoDate: string) {
    const rows = await db
      .select({
        date: sql<string>`date(${checkins.checkedInAt})`,
        count: sql<number>`count(*)`,
      })
      .from(checkins)
      .where(sql`date(${checkins.checkedInAt}) >= ${startIsoDate}`)
      .groupBy(sql`date(${checkins.checkedInAt})`)
      .orderBy(sql`date(${checkins.checkedInAt}) DESC`);

    return rows.map((r) => ({
      date: r.date,
      count: Number(r.count),
    }));
  },
};
