import { z } from "zod";
import { router, adminProcedure } from "../trpc";
import { companyService } from "../services/company-service";

export const adminCompaniesRouter = router({
  list: adminProcedure.query(async ({ ctx }) => {
    return companyService.listCompanies(ctx.db);
  }),

  getById: adminProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      return companyService.getCompanyById(ctx.db, input.id);
    }),

  create: adminProcedure
    .input(
      z.object({
        name: z.string().min(1),
        contactEmail: z.string().email(),
        creditPoolBalance: z.number().int().default(0),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return companyService.createCompany(ctx.db, {
        name: input.name,
        contactEmail: input.contactEmail,
        creditPoolBalance: input.creditPoolBalance,
      });
    }),

  updateActive: adminProcedure
    .input(z.object({ id: z.number(), active: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      return companyService.updateActive(ctx.db, input.id, input.active);
    }),

  topUp: adminProcedure
    .input(z.object({ id: z.number(), amount: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      return companyService.topUp(ctx.db, input.id, input.amount);
    }),

  linkMember: adminProcedure
    .input(z.object({ companyId: z.number(), userId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return companyService.linkMember(ctx.db, input.companyId, input.userId);
    }),

  unlinkMember: adminProcedure
    .input(z.object({ companyMemberId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return companyService.unlinkMember(ctx.db, input.companyMemberId);
    }),
});
