import { z } from "zod";
import { router, adminProcedure } from "../trpc";
import { adminReportService } from "../services/admin-report-service";

export const adminRouter = router({
  stats: adminProcedure.query(async ({ ctx }) => {
    return adminReportService.getDashboardStats(ctx.db);
  }),

  classUtilisation: adminProcedure
    .input(z.object({ limit: z.number().default(10) }).default({}))
    .query(async ({ ctx, input }) => {
      return adminReportService.getClassUtilisation(ctx.db, input.limit);
    }),

  revenueByMonth: adminProcedure.query(async ({ ctx }) => {
    return adminReportService.getRevenueByMonth(ctx.db);
  }),

  revenueByMethod: adminProcedure.query(async ({ ctx }) => {
    return adminReportService.getRevenueByMethod(ctx.db);
  }),

  expiringMemberships: adminProcedure.query(async ({ ctx }) => {
    return adminReportService.getExpiringMemberships(ctx.db);
  }),

  refundCount: adminProcedure.query(async ({ ctx }) => {
    return adminReportService.getRefundCount(ctx.db);
  }),

  checkinsPerDay: adminProcedure.query(async ({ ctx }) => {
    return adminReportService.getCheckinsPerDay(ctx.db);
  }),

  topTrainers: adminProcedure.query(async ({ ctx }) => {
    return adminReportService.getTopTrainers(ctx.db);
  }),

  noShowList: adminProcedure.query(async ({ ctx }) => {
    return adminReportService.getNoShowList(ctx.db);
  }),
});
