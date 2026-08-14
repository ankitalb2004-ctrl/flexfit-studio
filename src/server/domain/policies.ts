/**
 * Domain Policies & Business Constants
 *
 * Centralizes all gym rules, time thresholds, and calculation logic.
 * Pulls repeated rules across routers into a single, well-tested module.
 */

export const StudioPolicies = {
  /** Free cancellation window for personal bookings (hours before class starts) */
  FREE_CANCELLATION_HOURS: 12,

  /** Free cancellation window for corporate bookings (hours before class starts) */
  CORPORATE_FREE_CANCELLATION_HOURS: 24,

  /** Maximum window before class starts to self-serve reschedule (hours) */
  FREE_RESCHEDULE_HOURS: 4,

  /** Credits threshold treated as unlimited (never decrements or increments) */
  UNLIMITED_CREDITS_THRESHOLD: 999,

  /** Session expiration duration in days */
  SESSION_EXPIRATION_DAYS: 30,

  /** Default lookahead for kiosk check-in in hours */
  KIOSK_LOOKAHEAD_HOURS: 2,

  /** Standard reporting window in days */
  REPORTING_WINDOW_DAYS: 14,
} as const;

/**
 * Calculates hours between a future ISO date string and a reference time (default: now).
 * Returns positive if the ISO date is in the future, negative if in the past.
 */
export function hoursUntil(isoString: string, referenceTime = new Date()): number {
  const target = new Date(isoString).getTime();
  const now = referenceTime.getTime();
  return (target - now) / 36e5;
}

/**
 * Checks if a class is eligible for free cancellation based on the policy threshold.
 */
export function isEligibleForFreeCancellation(
  startsAt: string,
  policyHours: number = StudioPolicies.FREE_CANCELLATION_HOURS,
  now = new Date(),
): boolean {
  return hoursUntil(startsAt, now) >= policyHours;
}

/**
 * Checks if a class is eligible for reschedule (must be at least FREE_RESCHEDULE_HOURS before class).
 */
export function isEligibleForReschedule(
  startsAt: string,
  now = new Date(),
): boolean {
  return hoursUntil(startsAt, now) >= StudioPolicies.FREE_RESCHEDULE_HOURS;
}

/**
 * Checks if a credit amount is considered unlimited.
 */
export function isUnlimitedCredits(credits: number): boolean {
  return credits >= StudioPolicies.UNLIMITED_CREDITS_THRESHOLD;
}

/**
 * Adds days to an ISO date string and returns YYYY-MM-DD.
 */
export function addDaysToIso(dateIso: string, days: number): string {
  const d = new Date(dateIso);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Formats a Date object as ISO date string (YYYY-MM-DD).
 */
export function toIsoDateOnly(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}
