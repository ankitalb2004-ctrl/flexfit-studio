# ADR 004: Corporate Credit Pools vs. Personal Memberships

## Status
Accepted (Preserved Legacy Model with Service Separation)

## Context
When enterprise corporate memberships were introduced in late 2025, the developer decided:
> *"Companies hold a shared credit pool. Corporate members book against the pool instead of a personal membership. Separate booking table so the existing personal flow is untouched."*

This created a parallel schema (`companies`, `companyMembers`, `corporateBookings`) alongside (`memberships`, `bookings`).

We evaluated two approaches during refactoring:
1. **Unify into a single `bookings` table** with a polymorphic `billingSource` (`personal` vs `corporate`).
2. **Preserve the separate tables** while isolating logic into dedicated services (`BookingService` and `CorporateBookingService`).

## Decision
Retain the separate `bookings` and `corporateBookings` tables in the database schema while creating distinct, cleanly isolated services and repositories.

### Rationale:
- **Strict Invariance**: Merging tables would risk subtle breaking changes to existing raw database queries, schema push scripts, and third-party reports.
- **Divergent Rules**: Corporate bookings have fundamentally different lifecycle semantics:
  - 24h cancellation refund window (vs. 12h personal).
  - Deductions/refunds affect a shared company pool balance rather than an individual member's credit balance.
  - Kiosk check-ins record `bookingId: null` because `checkins.bookingId` has a foreign key to `bookings.id`.
- **Clean Service Encapsulation**: Placing logic in `CorporateBookingService` and `BookingService` provides clear, decoupled code without database migration risk.

## Consequences
### Positive:
- 100% backward compatibility with existing databases and seed data.
- Domain services clearly reflect the distinct business models for B2C (personal) and B2B (corporate).

### Negative:
- Two tables for bookings continue to exist in the schema.
