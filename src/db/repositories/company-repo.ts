import { and, desc, eq } from "drizzle-orm";
import { companies, companyMembers, corporateBookings, classes, users, type Company, type CompanyMember } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const companyRepo = {
  async findById(db: DbOrTx, id: number): Promise<Company | undefined> {
    return db.select().from(companies).where(eq(companies.id, id)).get();
  },

  async list(db: DbOrTx) {
    return db
      .select({
        id: companies.id,
        name: companies.name,
        contactEmail: companies.contactEmail,
        creditPoolBalance: companies.creditPoolBalance,
        active: companies.active,
        createdAt: companies.createdAt,
      })
      .from(companies)
      .orderBy(desc(companies.createdAt));
  },

  async create(
    db: DbOrTx,
    data: {
      name: string;
      contactEmail: string;
      creditPoolBalance?: number;
    },
  ): Promise<Company> {
    return db
      .insert(companies)
      .values({
        name: data.name,
        contactEmail: data.contactEmail,
        creditPoolBalance: data.creditPoolBalance ?? 0,
        active: true,
      })
      .returning()
      .get();
  },

  async updateActive(db: DbOrTx, id: number, active: boolean): Promise<Company | undefined> {
    return db
      .update(companies)
      .set({ active })
      .where(eq(companies.id, id))
      .returning()
      .get();
  },

  async updateBalance(db: DbOrTx, id: number, newBalance: number): Promise<Company | undefined> {
    return db
      .update(companies)
      .set({ creditPoolBalance: newBalance })
      .where(eq(companies.id, id))
      .returning()
      .get();
  },

  async findCompanyForMember(db: DbOrTx, userId: number) {
    return db
      .select()
      .from(companyMembers)
      .innerJoin(companies, eq(companyMembers.companyId, companies.id))
      .where(
        and(
          eq(companyMembers.userId, userId),
          eq(companies.active, true),
        ),
      )
      .get();
  },

  async findMembers(db: DbOrTx, companyId: number) {
    return db
      .select({
        id: users.id,
        companyMemberId: companyMembers.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
      })
      .from(companyMembers)
      .innerJoin(users, eq(companyMembers.userId, users.id))
      .where(eq(companyMembers.companyId, companyId))
      .orderBy(users.name);
  },

  async findRecentBookings(db: DbOrTx, companyId: number, limit = 20) {
    return db
      .select({
        id: corporateBookings.id,
        status: corporateBookings.status,
        creditsUsed: corporateBookings.creditsUsed,
        bookedAt: corporateBookings.bookedAt,
        className: classes.name,
        startsAt: classes.startsAt,
        memberName: users.name,
      })
      .from(corporateBookings)
      .innerJoin(classes, eq(corporateBookings.classId, classes.id))
      .innerJoin(users, eq(corporateBookings.userId, users.id))
      .where(eq(corporateBookings.companyId, companyId))
      .orderBy(desc(corporateBookings.bookedAt))
      .limit(limit);
  },

  async findMemberLink(
    db: DbOrTx,
    companyId: number,
    userId: number,
  ): Promise<CompanyMember | undefined> {
    return db
      .select()
      .from(companyMembers)
      .where(
        and(
          eq(companyMembers.userId, userId),
          eq(companyMembers.companyId, companyId),
        ),
      )
      .get();
  },

  async findMemberLinkById(db: DbOrTx, linkId: number): Promise<CompanyMember | undefined> {
    return db
      .select()
      .from(companyMembers)
      .where(eq(companyMembers.id, linkId))
      .get();
  },

  async linkMember(db: DbOrTx, companyId: number, userId: number): Promise<CompanyMember> {
    return db
      .insert(companyMembers)
      .values({ companyId, userId })
      .returning()
      .get();
  },

  async unlinkMember(db: DbOrTx, linkId: number): Promise<void> {
    await db.delete(companyMembers).where(eq(companyMembers.id, linkId));
  },
};
