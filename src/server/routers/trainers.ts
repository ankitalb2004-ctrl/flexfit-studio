import { z } from "zod";
import { router, protectedProcedure } from "../trpc";
import { trainerService } from "../services/trainer-service";

export const trainersRouter = router({
  upcomingClasses: protectedProcedure.query(async ({ ctx }) => {
    return trainerService.getUpcomingClasses(ctx.db, ctx.user.id, ctx.user.role);
  }),

  availability: protectedProcedure.query(async ({ ctx }) => {
    return trainerService.getAvailability(ctx.db, ctx.user.id, ctx.user.role);
  }),

  setAvailability: protectedProcedure
    .input(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        startTime: z.string(),
        endTime: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return trainerService.setAvailability(
        ctx.db,
        ctx.user.id,
        ctx.user.role,
        input,
      );
    }),

  removeAvailability: protectedProcedure
    .input(z.object({ dayOfWeek: z.number().int().min(0).max(6) }))
    .mutation(async ({ ctx, input }) => {
      return trainerService.removeAvailability(
        ctx.db,
        ctx.user.id,
        ctx.user.role,
        input.dayOfWeek,
      );
    }),

  checkAvailability: protectedProcedure
    .input(
      z.object({
        trainerId: z.number(),
        startsAt: z.string(),
        durationMin: z.number(),
      }),
    )
    .query(async ({ ctx, input }) => {
      return trainerService.checkAvailability(ctx.db, ctx.user.role, input);
    }),
});
