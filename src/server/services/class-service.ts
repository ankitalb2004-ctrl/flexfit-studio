import type { DbClient, DbOrTx } from "@/db/types";
import { classRepo } from "@/db/repositories/class-repo";
import { bookingRepo } from "@/db/repositories/booking-repo";
import { NotFoundError } from "@/server/domain/errors";
import type { GymClass } from "@/server/domain/types";

export const classService = {
  async listClasses(
    db: DbOrTx,
    options: { from?: string; to?: string; includeCancelled?: boolean } = {},
  ) {
    return classRepo.list(db, options);
  },

  async getById(db: DbOrTx, id: number) {
    const cls = await classRepo.findById(db, id);
    if (!cls) {
      throw new NotFoundError("Class not found.");
    }
    const roster = await classRepo.getRoster(db, cls.id);
    return { ...cls, roster };
  },

  async createClass(
    db: DbOrTx,
    data: {
      name: string;
      description?: string;
      trainerId?: number;
      room: string;
      capacity: number;
      startsAt: string;
      durationMin?: number;
      creditCost?: number;
    },
  ): Promise<GymClass> {
    return classRepo.create(db, data);
  },

  async updateClass(
    db: DbOrTx,
    id: number,
    patch: {
      name?: string;
      room?: string;
      capacity?: number;
      startsAt?: string;
      trainerId?: number | null;
    },
  ): Promise<GymClass> {
    const updated = await classRepo.update(db, id, patch);
    if (!updated) {
      throw new NotFoundError("Class not found.");
    }
    return updated;
  },

  async cancelClass(db: DbClient, id: number): Promise<GymClass> {
    return db.transaction(async (tx) => {
      const cls = await classRepo.update(tx, id, { cancelled: true });
      if (!cls) {
        throw new NotFoundError("Class not found.");
      }

      await bookingRepo.cancelAllForClass(tx, id);
      return cls;
    });
  },
};
