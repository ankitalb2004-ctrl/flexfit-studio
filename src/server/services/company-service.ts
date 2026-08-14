import type { DbOrTx } from "@/db/types";
import { companyRepo } from "@/db/repositories/company-repo";
import { userRepo } from "@/db/repositories/user-repo";
import { BadRequestError, ConflictError, NotFoundError } from "@/server/domain/errors";
import type { Company, CompanyMember } from "@/server/domain/types";

export const companyService = {
  async listCompanies(db: DbOrTx) {
    return companyRepo.list(db);
  },

  async getCompanyById(db: DbOrTx, id: number) {
    const company = await companyRepo.findById(db, id);
    if (!company) {
      throw new NotFoundError("Company not found.");
    }

    const members = await companyRepo.findMembers(db, company.id);
    const recentBookings = await companyRepo.findRecentBookings(db, company.id, 20);

    return {
      ...company,
      members,
      recentBookings,
    };
  },

  async createCompany(
    db: DbOrTx,
    data: {
      name: string;
      contactEmail: string;
      creditPoolBalance?: number;
    },
  ): Promise<Company> {
    return companyRepo.create(db, data);
  },

  async updateActive(db: DbOrTx, id: number, active: boolean): Promise<Company> {
    const updated = await companyRepo.updateActive(db, id, active);
    if (!updated) {
      throw new NotFoundError("Company not found.");
    }
    return updated;
  },

  async topUp(db: DbOrTx, id: number, amount: number): Promise<Company> {
    const company = await companyRepo.findById(db, id);
    if (!company) {
      throw new NotFoundError("Company not found.");
    }

    const updated = await companyRepo.updateBalance(
      db,
      id,
      company.creditPoolBalance + amount,
    );
    if (!updated) {
      throw new NotFoundError("Company not found.");
    }
    return updated;
  },

  async linkMember(
    db: DbOrTx,
    companyId: number,
    userId: number,
  ): Promise<CompanyMember> {
    const company = await companyRepo.findById(db, companyId);
    if (!company) {
      throw new NotFoundError("Company not found.");
    }

    const user = await userRepo.findById(db, userId);
    if (!user) {
      throw new NotFoundError("User not found.");
    }
    if (user.role !== "member") {
      throw new BadRequestError("Only members can be linked to companies.");
    }

    const existing = await companyRepo.findMemberLink(db, companyId, userId);
    if (existing) {
      throw new ConflictError("This member is already linked to this company.");
    }

    return companyRepo.linkMember(db, companyId, userId);
  },

  async unlinkMember(db: DbOrTx, companyMemberId: number): Promise<{ ok: boolean }> {
    const companyMember = await companyRepo.findMemberLinkById(db, companyMemberId);
    if (!companyMember) {
      throw new NotFoundError("Company member link not found.");
    }

    await companyRepo.unlinkMember(db, companyMemberId);
    return { ok: true };
  },
};
