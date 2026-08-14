import { z } from "zod";
import { router, protectedProcedure, staffProcedure } from "../trpc";
import { corporateBookingService } from "../services/corporate-booking-service";
import { StudioPolicies } from "../domain/policies";

export const CORPORATE_FREE_CANCELLATION_HOURS =
  StudioPolicies.CORPORATE_FREE_CANCELLATION_HOURS;

export const corporateBookingsRouter = router({
  mine: protectedProcedure
    .input(z.object({ includePast: z.boolean().default(false) }).default({}))
    .query(async ({ ctx, input }) => {
      return corporateBookingService.getMyBookings(
        ctx.db,
        ctx.user.id,
        input.includePast,
      );
    }),

  book: protectedProcedure
    .input(z.object({ classId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return corporateBookingService.bookClass(ctx.db, ctx.user.id, input.classId);
    }),

  cancel: protectedProcedure
    .input(z.object({ bookingId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return corporateBookingService.cancelBooking(
        ctx.db,
        ctx.user.id,
        ctx.user.role,
        input.bookingId,
      );
    }),

  markAttended: staffProcedure
    .input(
      z.object({
        bookingId: z.number(),
        source: z.enum(["front_desk", "kiosk", "app"]).default("front_desk"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return corporateBookingService.markAttended(
        ctx.db,
        input.bookingId,
        input.source,
      );
    }),

  rosterFor: staffProcedure
    .input(z.object({ classId: z.number() }))
    .query(async ({ ctx, input }) => {
      return corporateBookingService.getRoster(ctx.db, input.classId);
    }),
});
