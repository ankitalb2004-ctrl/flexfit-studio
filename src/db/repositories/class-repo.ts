import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { classes, bookings, users, type GymClass } from "@/db/schema";
import type { DbOrTx } from "@/db/types";

export const classRepo = {
  async findById(db: DbOrTx, id: number): Promise<GymClass | undefined> {
    return db.select().from(classes).where(eq(classes.id, id)).get();
  },

  async list(
    db: DbOrTx,
    options: {
      from?: string;
      to?: string;
      includeCancelled?: boolean;
    } = {},
  ) {
    const filters = [];
    if (options.from) filters.push(gte(classes.startsAt, options.from));
    if (options.to) filters.push(lte(classes.startsAt, options.to));
    if (!options.includeCancelled) filters.push(eq(classes.cancelled, false));

    const rows = await db
      .select({
        id: classes.id,
        name: classes.name,
        description: classes.description,
        room: classes.room,
        capacity: classes.capacity,
        startsAt: classes.startsAt,
        durationMin: classes.durationMin,
        creditCost: classes.creditCost,
        cancelled: classes.cancelled,
        trainerId: classes.trainerId,
        createdAt: classes.createdAt,
        trainerName: users.name,
        booked: sql<number>`(
          select count(*) from ${bookings}
          where ${bookings.classId} = ${classes.id}
            and ${bookings.status} = 'booked'
        )`.as("booked"),
      })
      .from(classes)
      .leftJoin(users, eq(classes.trainerId, users.id))
      .where(filters.length ? and(...filters) : undefined)
      .orderBy(asc(classes.startsAt));

    return rows.map((r) => ({
      ...r,
      spotsLeft: Math.max(0, r.capacity - Number(r.booked)),
      full: Number(r.booked) >= r.capacity,
    }));
  },

  async create(
    db: DbOrTx,
    data: {
      name: string;
      description?: string | null;
      trainerId?: number | null;
      room: string;
      capacity: number;
      startsAt: string;
      durationMin?: number;
      creditCost?: number;
    },
  ): Promise<GymClass> {
    return db
      .insert(classes)
      .values({
        name: data.name,
        description: data.description ?? null,
        trainerId: data.trainerId ?? null,
        room: data.room,
        capacity: data.capacity,
        startsAt: data.startsAt,
        durationMin: data.durationMin ?? 60,
        creditCost: data.creditCost ?? 1,
      })
      .returning()
      .get();
  },

  async update(
    db: DbOrTx,
    id: number,
    patch: Partial<Pick<GymClass, "name" | "room" | "capacity" | "startsAt" | "trainerId" | "cancelled">>,
  ): Promise<GymClass | undefined> {
    return db
      .update(classes)
      .set(patch)
      .where(eq(classes.id, id))
      .returning()
      .get();
  },

  async getRoster(db: DbOrTx, classId: number) {
    return db
      .select({
        bookingId: bookings.id,
        status: bookings.status,
        memberId: users.id,
        memberName: users.name,
        memberEmail: users.email,
        bookedAt: bookings.bookedAt,
      })
      .from(bookings)
      .innerJoin(users, eq(bookings.userId, users.id))
      .where(eq(bookings.classId, classId))
      .orderBy(asc(bookings.bookedAt));
  },

  async findConflictingForTrainer(
    db: DbOrTx,
    trainerId: number,
    _classStart: Date,
    _classEnd: Date,
  ) {
    return db
      .select()
      .from(classes)
      .where(and(eq(classes.trainerId, trainerId), eq(classes.cancelled, false)));
  },
};
