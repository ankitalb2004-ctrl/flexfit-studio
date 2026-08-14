import { and, eq, gte, sql } from "drizzle-orm";
import { users, memberships, classes, payments, checkins, bookings } from "@/db/schema";
import type { DbOrTx } from "@/db/types";
import { membershipRepo } from "@/db/repositories/membership-repo";
import { paymentRepo } from "@/db/repositories/payment-repo";
import { checkinRepo } from "@/db/repositories/checkin-repo";
import { trainerRepo } from "@/db/repositories/trainer-repo";
import { StudioPolicies } from "@/server/domain/policies";

export const adminReportService = {
  async getDashboardStats(db: DbOrTx) {
    const today = new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();

    const [{ totalMembers }] = await db
      .select({ totalMembers: sql<number>`count(*)` })
      .from(users)
      .where(eq(users.role, "member"));

    const [{ activeMemberships }] = await db
      .select({ activeMemberships: sql<number>`count(*)` })
      .from(memberships)
      .where(
        and(
          eq(memberships.status, "active"),
          sql`${memberships.endDate} >= ${today}`,
        ),
      );

    const [{ upcomingClasses }] = await db
      .select({ upcomingClasses: sql<number>`count(*)` })
      .from(classes)
      .where(and(gte(classes.startsAt, now), eq(classes.cancelled, false)));

    const [{ revenueCents }] = await db
      .select({ revenueCents: sql<number>`coalesce(sum(amount_cents), 0)` })
      .from(payments)
      .where(eq(payments.status, "paid"));

    const [{ totalCheckins }] = await db
      .select({ totalCheckins: sql<number>`count(*)` })
      .from(checkins);

    const [{ pendingPayments }] = await db
      .select({ pendingPayments: sql<number>`count(*)` })
      .from(payments)
      .where(eq(payments.status, "pending"));

    return {
      totalMembers: Number(totalMembers),
      activeMemberships: Number(activeMemberships),
      upcomingClasses: Number(upcomingClasses),
      revenueCents: Number(revenueCents),
      totalCheckins: Number(totalCheckins),
      pendingPayments: Number(pendingPayments),
    };
  },

  async getClassUtilisation(db: DbOrTx, limit = 10) {
    const rows = await db
      .select({
        id: classes.id,
        name: classes.name,
        startsAt: classes.startsAt,
        capacity: classes.capacity,
        booked: sql<number>`(
          select count(*) from ${bookings}
          where ${bookings.classId} = ${classes.id}
            and ${bookings.status} in ('booked','attended')
        )`.as("booked"),
      })
      .from(classes)
      .where(eq(classes.cancelled, false))
      .limit(limit);

    return rows.map((r) => ({
      ...r,
      booked: Number(r.booked),
      utilisation: r.capacity ? Number(r.booked) / r.capacity : 0,
    }));
  },

  async getRevenueByMonth(db: DbOrTx) {
    return paymentRepo.getRevenueByMonth(db);
  },

  async getRevenueByMethod(db: DbOrTx) {
    return paymentRepo.getRevenueByMethod(db);
  },

  async getExpiringMemberships(db: DbOrTx, windowDays = StudioPolicies.REPORTING_WINDOW_DAYS) {
    return membershipRepo.findExpiring(db, windowDays);
  },

  async getRefundCount(db: DbOrTx): Promise<{ count: number }> {
    const count = await paymentRepo.countRefunds(db);
    return { count };
  },

  async getCheckinsPerDay(db: DbOrTx, windowDays = StudioPolicies.REPORTING_WINDOW_DAYS) {
    const start = new Date();
    start.setDate(start.getDate() - windowDays);
    const startStr = start.toISOString().slice(0, 10);
    return checkinRepo.getCheckinsPerDay(db, startStr);
  },

  async getTopTrainers(
    db: DbOrTx,
    windowDays = StudioPolicies.REPORTING_WINDOW_DAYS,
    limit = 10,
  ) {
    const start = new Date();
    start.setDate(start.getDate() - windowDays);
    const startStr = start.toISOString().slice(0, 10);
    return trainerRepo.getTopTrainers(db, startStr, limit);
  },

  async getNoShowList(db: DbOrTx, windowDays = StudioPolicies.REPORTING_WINDOW_DAYS) {
    const start = new Date();
    start.setDate(start.getDate() - windowDays);
    const startStr = start.toISOString().slice(0, 10);
    return trainerRepo.getNoShows(db, startStr);
  },
};
