import type {
  User,
  Session,
  MembershipPlan,
  Membership,
  GymClass,
  Booking,
  Checkin,
  Payment,
  Notification,
  TrainerAvailability,
  Company,
  CompanyMember,
  CorporateBooking,
  Reschedule,
} from "@/db/schema";

export type {
  User,
  Session,
  MembershipPlan,
  Membership,
  GymClass,
  Booking,
  Checkin,
  Payment,
  Notification,
  TrainerAvailability,
  Company,
  CompanyMember,
  CorporateBooking,
  Reschedule,
};

export type UserRole = "member" | "trainer" | "admin";
export type BookingStatus = "booked" | "cancelled" | "attended" | "no_show" | "waitlisted";
export type MembershipStatus = "active" | "expired" | "cancelled" | "frozen";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type PaymentMethod = "card" | "cash" | "upi" | "transfer";
export type CheckinSource = "front_desk" | "kiosk" | "app";
export type NotificationType =
  | "waitlist_promotion"
  | "class_cancelled"
  | "membership_expiring"
  | "announcement";

export interface BookingWithClass {
  id: number;
  status: BookingStatus;
  creditsUsed: number;
  bookedAt: string;
  classId: number;
  className: string;
  room: string;
  startsAt: string;
  durationMin: number;
  cancelled: boolean;
}

export interface CorporateBookingWithClassAndCompany extends BookingWithClass {
  companyName: string;
}

export interface WaitlistEntry {
  bookingId: number;
  classId: number;
  className: string;
  room: string;
  startsAt: string;
  durationMin: number;
  capacity: number;
  bookedAt: string;
  position: number;
}

export interface ClassWithAvailability extends GymClass {
  trainerName: string | null;
  booked: number;
  spotsLeft: number;
  full: boolean;
}

export interface MemberProfile {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  membership: {
    id: number;
    status: MembershipStatus;
    startDate: string;
    endDate: string;
    creditsRemaining: number;
    planName: string;
    planCredits: number;
  } | null;
  classesAttended: number;
}
