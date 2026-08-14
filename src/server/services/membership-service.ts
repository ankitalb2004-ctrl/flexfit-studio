import type { DbClient, DbOrTx } from "@/db/types";
import { userRepo } from "@/db/repositories/user-repo";
import { membershipRepo } from "@/db/repositories/membership-repo";
import { bookingRepo } from "@/db/repositories/booking-repo";
import { paymentRepo } from "@/db/repositories/payment-repo";
import { addDaysToIso, toIsoDateOnly } from "@/server/domain/policies";
import { BadRequestError, NotFoundError } from "@/server/domain/errors";
import type { MemberProfile, Membership, MembershipPlan, User, UserRole } from "@/server/domain/types";

export const membershipService = {
  async getProfile(db: DbOrTx, user: User): Promise<MemberProfile> {
    const membership = await membershipRepo.findActiveWithPlanForUser(db, user.id);
    const attended = await bookingRepo.countAttendedForUser(db, user.id);

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      membership: membership ?? null,
      classesAttended: attended,
    };
  },

  async updateProfile(
    db: DbOrTx,
    userId: number,
    patch: { name?: string; phone?: string | null },
  ): Promise<User | undefined> {
    return userRepo.update(db, userId, patch);
  },

  async searchMembers(db: DbOrTx, query = "", limit = 50) {
    return userRepo.search(db, query, limit);
  },

  async getMemberById(db: DbOrTx, id: number) {
    const user = await userRepo.findById(db, id);
    if (!user) {
      throw new NotFoundError("Member not found.");
    }

    const membershipsList = await membershipRepo.findHistoryForUser(db, user.id);
    const { passwordHash: _omit, ...safeUser } = user;

    return {
      ...safeUser,
      memberships: membershipsList,
    };
  },

  async setActive(db: DbOrTx, id: number, active: boolean): Promise<User | undefined> {
    return userRepo.update(db, id, { active });
  },

  async setRole(db: DbOrTx, id: number, role: UserRole): Promise<User | undefined> {
    return userRepo.update(db, id, { role });
  },

  async lookupByEmailOrPhone(db: DbOrTx, query: string): Promise<User> {
    const user = await userRepo.findByEmailOrPhone(db, query);
    if (!user || user.role !== "member") {
      throw new NotFoundError("Member not found.");
    }
    return user;
  },

  // Membership Plans
  async listPlans(db: DbOrTx, includeInactive = false): Promise<MembershipPlan[]> {
    return membershipRepo.listPlans(db, includeInactive);
  },

  async subscribePlan(
    db: DbClient,
    userId: number,
    planId: number,
    method: "card" | "cash" | "upi" | "transfer" = "card",
  ): Promise<Membership> {
    return db.transaction(async (tx) => {
      const plan = await membershipRepo.findPlanById(tx, planId);
      if (!plan) {
        throw new NotFoundError("Plan not found.");
      }
      if (!plan.active) {
        throw new BadRequestError("This plan is no longer available.");
      }

      const today = toIsoDateOnly();
      const endDate = addDaysToIso(today, plan.durationDays);

      const membership = await membershipRepo.create(tx, {
        userId,
        planId: plan.id,
        startDate: today,
        endDate,
        creditsRemaining: plan.classCredits,
        status: "active",
      });

      await paymentRepo.create(tx, {
        userId,
        membershipId: membership.id,
        amountCents: plan.priceCents,
        method,
        status: "paid",
        reference: `PAY-${Date.now()}`,
      });

      return membership;
    });
  },

  async createPlan(
    db: DbOrTx,
    data: {
      name: string;
      description?: string;
      priceCents: number;
      durationDays: number;
      classCredits?: number;
    },
  ): Promise<MembershipPlan> {
    return membershipRepo.createPlan(db, data);
  },

  async setPlanActive(db: DbOrTx, id: number, active: boolean): Promise<MembershipPlan | undefined> {
    return membershipRepo.updatePlanActive(db, id, active);
  },
};
