import type { DbOrTx } from "@/db/types";
import { userRepo } from "@/db/repositories/user-repo";
import { bookingRepo } from "@/db/repositories/booking-repo";
import { checkinRepo } from "@/db/repositories/checkin-repo";
import { StudioPolicies } from "@/server/domain/policies";
import { NotFoundError } from "@/server/domain/errors";
import type { CheckinSource, User } from "@/server/domain/types";

export const attendanceService = {
  async lookupMemberForKiosk(db: DbOrTx, query: string): Promise<User> {
    const user = await userRepo.findByEmailOrPhone(db, query);
    if (!user || user.role !== "member") {
      throw new NotFoundError("Member not found.");
    }
    return user;
  },

  async getUpcomingClassesForMember(
    db: DbOrTx,
    userId: number,
    hoursAhead = StudioPolicies.KIOSK_LOOKAHEAD_HOURS,
  ) {
    const now = new Date().toISOString();
    const futureTime = new Date(Date.now() + hoursAhead * 36e5).toISOString();
    return bookingRepo.findUpcomingForMember(db, userId, now, futureTime);
  },

  async markCheckin(
    db: DbOrTx,
    data: {
      userId: number;
      bookingId?: number | null;
      source?: CheckinSource;
    },
  ) {
    return checkinRepo.create(db, data);
  },
};
