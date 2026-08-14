import { desc, eq, sql } from "drizzle-orm";
import { payments, users, memberships, membershipPlans, type Payment } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const paymentRepo = {
  async findById(db: DbOrTx, id: number): Promise<Payment | undefined> {
    return db.select().from(payments).where(eq(payments.id, id)).get();
  },

  async create(
    db: DbOrTx,
    data: {
      userId: number;
      membershipId?: number | null;
      amountCents: number;
      method: "card" | "cash" | "upi" | "transfer";
      status?: "pending" | "paid" | "failed" | "refunded";
      reference?: string | null;
    },
  ): Promise<Payment> {
    return db
      .insert(payments)
      .values({
        userId: data.userId,
        membershipId: data.membershipId ?? null,
        amountCents: data.amountCents,
        method: data.method,
        status: data.status ?? "pending",
        reference: data.reference ?? null,
      })
      .returning()
      .get();
  },

  async updateStatus(
    db: DbOrTx,
    id: number,
    status: "pending" | "paid" | "failed" | "refunded",
  ): Promise<Payment | undefined> {
    return db
      .update(payments)
      .set({ status })
      .where(eq(payments.id, id))
      .returning()
      .get();
  },

  async findUserPayments(db: DbOrTx, userId: number) {
    return db
      .select({
        id: payments.id,
        amountCents: payments.amountCents,
        method: payments.method,
        status: payments.status,
        reference: payments.reference,
        createdAt: payments.createdAt,
        planName: membershipPlans.name,
      })
      .from(payments)
      .leftJoin(memberships, eq(payments.membershipId, memberships.id))
      .leftJoin(membershipPlans, eq(memberships.planId, membershipPlans.id))
      .where(eq(payments.userId, userId))
      .orderBy(desc(payments.createdAt));
  },

  async findAll(db: DbOrTx, limit = 100) {
    return db
      .select({
        id: payments.id,
        amountCents: payments.amountCents,
        method: payments.method,
        status: payments.status,
        reference: payments.reference,
        createdAt: payments.createdAt,
        memberName: users.name,
        memberEmail: users.email,
      })
      .from(payments)
      .innerJoin(users, eq(payments.userId, users.id))
      .orderBy(desc(payments.createdAt))
      .limit(limit);
  },

  async countRefunds(db: DbOrTx): Promise<number> {
    const [result] = await db
      .select({ count: sql<number>`count(*)` })
      .from(payments)
      .where(eq(payments.status, "refunded"));

    return Number(result?.count ?? 0);
  },

  async getRevenueByMonth(db: DbOrTx) {
    const rows = await db
      .select({
        month: sql<string>`strftime('%Y-%m', ${payments.createdAt})`,
        totalCents: sql<number>`coalesce(sum(${payments.amountCents}), 0)`,
      })
      .from(payments)
      .where(eq(payments.status, "paid"))
      .groupBy(sql`strftime('%Y-%m', ${payments.createdAt})`)
      .orderBy(sql`strftime('%Y-%m', ${payments.createdAt}) DESC`);

    return rows.map((r) => ({
      month: r.month,
      totalCents: Number(r.totalCents),
    }));
  },

  async getRevenueByMethod(db: DbOrTx) {
    const rows = await db
      .select({
        method: payments.method,
        totalCents: sql<number>`coalesce(sum(${payments.amountCents}), 0)`,
        count: sql<number>`count(*)`,
      })
      .from(payments)
      .where(eq(payments.status, "paid"))
      .groupBy(payments.method)
      .orderBy(sql`sum(${payments.amountCents}) DESC`);

    return rows.map((r) => ({
      method: r.method,
      totalCents: Number(r.totalCents),
      count: Number(r.count),
    }));
  },
};
