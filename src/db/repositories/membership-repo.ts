import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { memberships, membershipPlans, users, type Membership, type MembershipPlan } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const membershipRepo = {
  async findActiveForUser(db: DbOrTx, userId: number): Promise<Membership | undefined> {
    const today = new Date().toISOString().slice(0, 10);
    return db
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, userId),
          eq(memberships.status, "active"),
          gte(memberships.endDate, today),
        ),
      )
      .orderBy(desc(memberships.endDate))
      .get();
  },

  async findActiveWithPlanForUser(db: DbOrTx, userId: number) {
    return db
      .select({
        id: memberships.id,
        status: memberships.status,
        startDate: memberships.startDate,
        endDate: memberships.endDate,
        creditsRemaining: memberships.creditsRemaining,
        planName: membershipPlans.name,
        planCredits: membershipPlans.classCredits,
      })
      .from(memberships)
      .innerJoin(membershipPlans, eq(memberships.planId, membershipPlans.id))
      .where(eq(memberships.userId, userId))
      .orderBy(desc(memberships.endDate))
      .get();
  },

  async findById(db: DbOrTx, id: number): Promise<Membership | undefined> {
    return db.select().from(memberships).where(eq(memberships.id, id)).get();
  },

  async findHistoryForUser(db: DbOrTx, userId: number) {
    return db
      .select({
        id: memberships.id,
        planName: membershipPlans.name,
        startDate: memberships.startDate,
        endDate: memberships.endDate,
        status: memberships.status,
        creditsRemaining: memberships.creditsRemaining,
      })
      .from(memberships)
      .innerJoin(membershipPlans, eq(memberships.planId, membershipPlans.id))
      .where(eq(memberships.userId, userId))
      .orderBy(desc(memberships.startDate));
  },

  async create(
    db: DbOrTx,
    data: {
      userId: number;
      planId: number;
      startDate: string;
      endDate: string;
      creditsRemaining: number;
      status?: "active" | "expired" | "cancelled" | "frozen";
    },
  ): Promise<Membership> {
    return db
      .insert(memberships)
      .values({
        userId: data.userId,
        planId: data.planId,
        startDate: data.startDate,
        endDate: data.endDate,
        creditsRemaining: data.creditsRemaining,
        status: data.status ?? "active",
      })
      .returning()
      .get();
  },

  async updateCredits(db: DbOrTx, id: number, creditsRemaining: number): Promise<void> {
    await db
      .update(memberships)
      .set({ creditsRemaining })
      .where(eq(memberships.id, id));
  },

  async updateStatus(
    db: DbOrTx,
    id: number,
    status: "active" | "expired" | "cancelled" | "frozen",
  ): Promise<void> {
    await db
      .update(memberships)
      .set({ status })
      .where(eq(memberships.id, id));
  },

  async findExpiring(db: DbOrTx, windowDays = 14) {
    const today = new Date().toISOString().slice(0, 10);
    const inFuture = new Date(Date.now() + windowDays * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    return db
      .select({
        memberId: users.id,
        memberName: users.name,
        memberEmail: users.email,
        planName: membershipPlans.name,
        expiresAt: memberships.endDate,
      })
      .from(memberships)
      .innerJoin(users, eq(memberships.userId, users.id))
      .innerJoin(membershipPlans, eq(memberships.planId, membershipPlans.id))
      .where(
        and(
          eq(memberships.status, "active"),
          gte(memberships.endDate, today),
          lte(memberships.endDate, inFuture),
        ),
      )
      .orderBy(memberships.endDate);
  },

  // Plan queries
  async findPlanById(db: DbOrTx, id: number): Promise<MembershipPlan | undefined> {
    return db.select().from(membershipPlans).where(eq(membershipPlans.id, id)).get();
  },

  async listPlans(db: DbOrTx, includeInactive = false): Promise<MembershipPlan[]> {
    const rows = await db.select().from(membershipPlans);
    return includeInactive ? rows : rows.filter((p) => p.active);
  },

  async createPlan(
    db: DbOrTx,
    data: {
      name: string;
      description?: string | null;
      priceCents: number;
      durationDays: number;
      classCredits?: number;
    },
  ): Promise<MembershipPlan> {
    return db
      .insert(membershipPlans)
      .values({
        name: data.name,
        description: data.description ?? null,
        priceCents: data.priceCents,
        durationDays: data.durationDays,
        classCredits: data.classCredits ?? 0,
      })
      .returning()
      .get();
  },

  async updatePlanActive(db: DbOrTx, id: number, active: boolean): Promise<MembershipPlan | undefined> {
    return db
      .update(membershipPlans)
      .set({ active })
      .where(eq(membershipPlans.id, id))
      .returning()
      .get();
  },
};
