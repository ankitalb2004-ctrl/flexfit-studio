import { desc, eq, sql } from "drizzle-orm";
import { reschedules, classes, type Reschedule } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const rescheduleRepo = {
  async create(
    db: DbOrTx,
    data: {
      userId: number;
      fromBookingId: number;
      toBookingId: number;
      fromClassId: number;
      toClassId: number;
    },
  ): Promise<Reschedule> {
    return db
      .insert(reschedules)
      .values(data)
      .returning()
      .get();
  },

  async findHistoryForUser(db: DbOrTx, userId: number) {
    return db
      .select({
        id: reschedules.id,
        rescheduledAt: reschedules.rescheduledAt,
        fromClassName: classes.name,
        fromClassTime: sql<string>`(
          SELECT ${classes.startsAt} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.fromClassId}
        )`,
        fromClassRoom: sql<string>`(
          SELECT ${classes.room} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.fromClassId}
        )`,
        toClassName: sql<string>`(
          SELECT ${classes.name} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.toClassId}
        )`,
        toClassTime: sql<string>`(
          SELECT ${classes.startsAt} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.toClassId}
        )`,
        toClassRoom: sql<string>`(
          SELECT ${classes.room} FROM ${classes}
          WHERE ${classes.id} = ${reschedules.toClassId}
        )`,
      })
      .from(reschedules)
      .innerJoin(classes, eq(reschedules.fromClassId, classes.id))
      .where(eq(reschedules.userId, userId))
      .orderBy(desc(reschedules.rescheduledAt));
  },
};
