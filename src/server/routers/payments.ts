import { z } from "zod";
import { router, protectedProcedure, adminProcedure } from "../trpc";
import { paymentService } from "../services/payment-service";

export const paymentsRouter = router({
  mine: protectedProcedure.query(async ({ ctx }) => {
    return paymentService.getMyPayments(ctx.db, ctx.user.id);
  }),

  all: adminProcedure
    .input(z.object({ limit: z.number().default(100) }).default({}))
    .query(async ({ ctx, input }) => {
      return paymentService.getAllPayments(ctx.db, input.limit);
    }),

  markPaid: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return paymentService.markPaid(ctx.db, input.id);
    }),

  refund: adminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return paymentService.refundPayment(ctx.db, input.id);
    }),
});
