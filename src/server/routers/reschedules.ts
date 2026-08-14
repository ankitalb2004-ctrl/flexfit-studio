import { z } from "zod";
import { router, protectedProcedure } from "../trpc";
import { rescheduleService } from "../services/reschedule-service";
import { StudioPolicies } from "../domain/policies";

export const FREE_RESCHEDULE_HOURS = StudioPolicies.FREE_RESCHEDULE_HOURS;

export const reschedulesRouter = router({
  reschedule: protectedProcedure
    .input(
      z.object({
        fromBookingId: z.number(),
        toClassId: z.number(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return rescheduleService.rescheduleBooking(
        ctx.db,
        ctx.user.id,
        input.fromBookingId,
        input.toClassId,
      );
    }),

  history: protectedProcedure.query(async ({ ctx }) => {
    return rescheduleService.getHistory(ctx.db, ctx.user.id);
  }),

  validateReschedule: protectedProcedure
    .input(
      z.object({
        fromBookingId: z.number(),
        toClassId: z.number(),
      }),
    )
    .query(async ({ ctx, input }) => {
      return rescheduleService.validateReschedule(
        ctx.db,
        ctx.user.id,
        input.fromBookingId,
        input.toClassId,
      );
    }),
});
