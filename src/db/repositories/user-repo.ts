import { and, eq, like, or } from "drizzle-orm";
import { users, type User } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const userRepo = {
  async findById(db: DbOrTx, id: number): Promise<User | undefined> {
    return db.select().from(users).where(eq(users.id, id)).get();
  },

  async findByEmail(db: DbOrTx, email: string): Promise<User | undefined> {
    return db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase().trim()))
      .get();
  },

  async findByEmailOrPhone(db: DbOrTx, term: string): Promise<User | undefined> {
    const pattern = `%${term.trim()}%`;
    return db
      .select()
      .from(users)
      .where(or(like(users.email, pattern), like(users.phone, pattern)))
      .get();
  },

  async search(db: DbOrTx, query: string, limit = 50) {
    const term = `%${query.trim()}%`;
    return db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        role: users.role,
        active: users.active,
      })
      .from(users)
      .where(
        query.trim() ? or(like(users.name, term), like(users.email, term)) : undefined,
      )
      .limit(limit);
  },

  async create(
    db: DbOrTx,
    data: {
      email: string;
      passwordHash: string;
      name: string;
      phone?: string | null;
      role?: "member" | "trainer" | "admin";
    },
  ): Promise<User> {
    return db
      .insert(users)
      .values({
        email: data.email.toLowerCase().trim(),
        passwordHash: data.passwordHash,
        name: data.name,
        phone: data.phone ?? null,
        role: data.role ?? "member",
      })
      .returning()
      .get();
  },

  async update(
    db: DbOrTx,
    id: number,
    patch: Partial<Pick<User, "name" | "phone" | "active" | "role">>,
  ): Promise<User | undefined> {
    return db
      .update(users)
      .set(patch)
      .where(eq(users.id, id))
      .returning()
      .get();
  },

  async findActiveMembers(db: DbOrTx): Promise<{ id: number }[]> {
    return db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, "member"), eq(users.active, true)));
  },

  async findAllMembers(db: DbOrTx): Promise<{ id: number }[]> {
    return db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, "member"));
  },
};
