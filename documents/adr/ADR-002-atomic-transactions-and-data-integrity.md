# ADR 002: Atomic Transactions & Concurrency Safety

## Status
Accepted

## Context
Multiple workflows in FlexFit Studio modify several database tables simultaneously:
1. **Class Booking**: Checks capacity, creates a booking record, and decrements membership credits.
2. **Cancellation with Waitlist Promotion**: Cancels existing booking, refunds member credits (if eligible), finds oldest waitlisted member, updates their booking to `booked`, and decrements their credits.
3. **Rescheduling**: Validates window, creates target booking, cancels source booking, and writes audit record to `reschedules`.
4. **Plan Subscription**: Inserts membership record and generates paid payment receipt.

In the legacy code, these steps were executed as individual, non-transactional SQL statements. A network glitch, database lock, or process restart between statements resulted in inconsistent data (e.g. credits deducted with no booking, or bookings made past studio capacity).

## Decision
Enforce strict database transactions across all multi-step state mutations using `db.transaction(async (tx) => { ... })`.
Repository methods accept `DbOrTx` (`DbClient | DbTransaction`) to participate seamlessly inside active transaction scopes.

## Consequences
### Positive:
- **Atomicity**: Either all related operations succeed or all roll back automatically.
- **Data Integrity**: Impossible to create orphan bookings or corrupted credit balances.
- **Race Condition Protection**: SQLite ensures ACID isolation during transaction execution.

### Negative:
- Transactions must remain fast and concise to prevent holding locks in SQLite.
