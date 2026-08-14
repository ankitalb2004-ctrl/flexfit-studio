import type { DbOrTx } from "@/db/types";
import { notificationRepo } from "@/db/repositories/notification-repo";
import { userRepo } from "@/db/repositories/user-repo";

export const notificationService = {
  async getUnreadCount(db: DbOrTx, userId: number): Promise<number> {
    return notificationRepo.countUnread(db, userId);
  },

  async list(db: DbOrTx, userId: number, limit = 50) {
    return notificationRepo.listForUser(db, userId, limit);
  },

  async markAllAsRead(db: DbOrTx, userId: number): Promise<{ ok: boolean }> {
    await notificationRepo.markAllRead(db, userId);
    return { ok: true };
  },

  async broadcast(
    db: DbOrTx,
    data: { title: string; message: string },
  ): Promise<{ ok: boolean; count: number }> {
    const activeMembers = await userRepo.findAllMembers(db);

    if (activeMembers.length === 0) {
      return { ok: true, count: 0 };
    }

    const payload = activeMembers.map((member) => ({
      userId: member.id,
      type: "announcement" as const,
      title: data.title,
      message: data.message,
    }));

    await notificationRepo.createBatch(db, payload);
    return { ok: true, count: activeMembers.length };
  },
};
