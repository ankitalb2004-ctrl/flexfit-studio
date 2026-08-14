import { and, desc, eq, not, sql } from "drizzle-orm";
import { notifications, type Notification } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const notificationRepo = {
  async countUnread(db: DbOrTx, userId: number): Promise<number> {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          not(notifications.read),
        ),
      );

    return Number(count) || 0;
  },

  async listForUser(db: DbOrTx, userId: number, limit = 50): Promise<Notification[]> {
    return db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
  },

  async markAllRead(db: DbOrTx, userId: number): Promise<void> {
    await db
      .update(notifications)
      .set({ read: true })
      .where(
        and(
          eq(notifications.userId, userId),
          not(notifications.read),
        ),
      );
  },

  async createBatch(
    db: DbOrTx,
    data: {
      userId: number;
      type: "waitlist_promotion" | "class_cancelled" | "membership_expiring" | "announcement";
      title: string;
      message: string;
    }[],
  ): Promise<void> {
    if (data.length === 0) return;
    await db.insert(notifications).values(data);
  },
};
