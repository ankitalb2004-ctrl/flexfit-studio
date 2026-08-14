import { z } from "zod";
import { router, protectedProcedure, staffProcedure, adminProcedure } from "../trpc";
import { membershipService } from "../services/membership-service";

export const membersRouter = router({
  profile: protectedProcedure.query(async ({ ctx }) => {
    return membershipService.getProfile(ctx.db, ctx.user);
  }),

  updateProfile: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).optional(),
        phone: z.string().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return membershipService.updateProfile(ctx.db, ctx.user.id, input);
    }),

  search: staffProcedure
    .input(z.object({ q: z.string().default(""), limit: z.number().default(50) }))
    .query(async ({ ctx, input }) => {
      return membershipService.searchMembers(ctx.db, input.q, input.limit);
    }),

  byId: staffProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      return membershipService.getMemberById(ctx.db, input.id);
    }),

  setActive: adminProcedure
    .input(z.object({ id: z.number(), active: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      return membershipService.setActive(ctx.db, input.id, input.active);
    }),

  setRole: adminProcedure
    .input(
      z.object({
        id: z.number(),
        role: z.enum(["member", "trainer", "admin"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return membershipService.setRole(ctx.db, input.id, input.role);
    }),

  lookupByEmailOrPhone: staffProcedure
    .input(z.object({ query: z.string() }))
    .query(async ({ ctx, input }) => {
      return membershipService.lookupByEmailOrPhone(ctx.db, input.query);
    }),
});
