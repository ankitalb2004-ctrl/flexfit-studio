import { z } from "zod";
import { router, protectedProcedure, adminProcedure } from "../trpc";
import { notificationService } from "../services/notification-service";

export const notificationsRouter = router({
  unreadCount: protectedProcedure.query(async ({ ctx }) => {
    return notificationService.getUnreadCount(ctx.db, ctx.user.id);
  }),

  list: protectedProcedure
    .input(z.object({ limit: z.number().default(50) }).default({}))
    .query(async ({ ctx, input }) => {
      return notificationService.list(ctx.db, ctx.user.id, input.limit);
    }),

  markAllAsRead: protectedProcedure.mutation(async ({ ctx }) => {
    return notificationService.markAllAsRead(ctx.db, ctx.user.id);
  }),

  broadcast: adminProcedure
    .input(
      z.object({
        title: z.string(),
        message: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return notificationService.broadcast(ctx.db, input);
    }),
});
