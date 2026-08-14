import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { sessions } from "@/db/schema";
import type { DbOrTx } from "@/db/types";
import { userRepo } from "@/db/repositories/user-repo";
import { verifyPassword, hashPassword } from "@/lib/password";
import { StudioPolicies } from "@/server/domain/policies";
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from "@/server/domain/errors";
import type { User } from "@/server/domain/types";

export const authService = {
  async login(
    db: DbOrTx,
    credentials: { email: string; password: string },
  ): Promise<{ user: User; token: string; expiresAt: Date }> {
    const user = await userRepo.findByEmail(db, credentials.email);

    if (!user || !verifyPassword(credentials.password, user.passwordHash)) {
      throw new UnauthorizedError("Email or password is incorrect.");
    }

    if (!user.active) {
      throw new ForbiddenError("This account has been deactivated.");
    }

    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + StudioPolicies.SESSION_EXPIRATION_DAYS);

    await db.insert(sessions).values({
      userId: user.id,
      token,
      expiresAt: expiresAt.toISOString(),
    });

    return { user, token, expiresAt };
  },

  async register(
    db: DbOrTx,
    data: {
      email: string;
      password: string;
      name: string;
      phone?: string | null;
    },
  ): Promise<{ id: number; name: string }> {
    const existing = await userRepo.findByEmail(db, data.email);
    if (existing) {
      throw new ConflictError("An account with that email already exists.");
    }

    const created = await userRepo.create(db, {
      email: data.email,
      passwordHash: hashPassword(data.password),
      name: data.name,
      phone: data.phone ?? null,
      role: "member",
    });

    return { id: created.id, name: created.name };
  },

  async logout(db: DbOrTx, token?: string): Promise<{ ok: boolean }> {
    if (token) {
      await db.delete(sessions).where(eq(sessions.token, token));
    }
    return { ok: true };
  },
};
