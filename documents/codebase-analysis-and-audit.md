# Codebase Analysis & Refactoring Audit

## 1. Context & Background

The FlexFit Studio codebase evolved across multiple development iterations over two years. While functionality was fully operational, rapid feature additions resulted in technical debt, duplicated business rules, missing transaction boundaries, and tight coupling between the transport layer (tRPC) and the database (Drizzle).

---

## 2. Key Code Smells & Architectural Issues Identified

### A. Fat Routers with Anemic Domain Models
- **Problem**: Business rules were directly embedded within tRPC mutation and query procedures. For example, `bookings.ts`, `corporate-bookings.ts`, and `reschedules.ts` independently implemented capacity checks, time calculations, and waitlist logic.
- **Remedy**: Extracted cohesive **Domain Services** (`BookingService`, `CorporateBookingService`, `RescheduleService`, `MembershipService`, etc.) and consolidated business rules into pure policy functions in `src/server/domain/policies.ts`.

### B. Missing Transaction Boundaries
- **Problem**: Multi-step state updates (e.g. creating a booking + decrementing user credits, cancelling a booking + refunding credits + promoting waitlist + charging promoted user) ran as disjoint queries without `db.transaction()`. A server interruption or concurrent request could leave the database in an inconsistent state (e.g., booked without credit deduction, or credit deducted without booking).
- **Remedy**: Every multi-step mutation is now strictly wrapped in `db.transaction(async (tx) => { ... })`. Repositories accept `DbOrTx`, guaranteeing transaction isolation.

### C. Duplication Between Personal and Corporate Flows
- **Problem**: When corporate memberships were bolted on in 2025, developers created a parallel table (`corporateBookings`) and duplicated booking, cancellation, and roster logic.
- **Remedy**: While preserving the existing schema and separate tables for 100% backward compatibility, data access is now isolated into dedicated repositories (`bookingRepo` and `corporateBookingRepo`) and managed by distinct, well-tested domain services.

### D. Lack of Automated Tests
- **Problem**: `package.json` included `vitest`, but there were zero test files in the repository.
- **Remedy**: Implemented an automated test suite comprising unit tests for domain policies and integration tests for all primary workflows (booking, corporate pools, waitlists, rescheduling, attendance, trainer availability, and reporting).

### E. Untyped / Loose `any` Frontend State
- **Problem**: Several admin and kiosk frontend pages utilized `any` for member profiles and company linkages.
- **Remedy**: Refactored component state with strongly typed interfaces matching the tRPC response shapes.

---

## 3. Preserved Quirks & Intentional Design Defenses

As required by the specification, all behaviors and legacy design choices have been preserved exactly:

1. **Corporate Check-in `bookingId = null`**:
   - In `corporate-bookings.ts`, marking a corporate booking as attended inserts a `checkins` record with `bookingId: null` because the `checkins.bookingId` foreign key references the `bookings` table (personal), not `corporateBookings`. This behavior was preserved exactly to avoid breaking schema constraints.
2. **Cancellation Window Differences**:
   - Personal bookings use a 12-hour free cancellation window (`FREE_CANCELLATION_HOURS = 12`).
   - Corporate bookings use a 24-hour free cancellation window (`CORPORATE_FREE_CANCELLATION_HOURS = 24`).
   - Rescheduling uses a 4-hour window (`FREE_RESCHEDULE_HOURS = 4`).
   These differing policies are now cleanly codified in `src/server/domain/policies.ts`.
3. **Unlimited Credits Threshold (999)**:
   - Plans with >= 999 credits are treated as unlimited; credits are not decremented upon booking and not incremented on cancellation. This threshold is codified in `isUnlimitedCredits()`.
4. **Reschedule Credit Retention**:
   - Rescheduling swaps a booking to another session of the same class without charging additional credits, carrying over the original `creditsUsed`.
