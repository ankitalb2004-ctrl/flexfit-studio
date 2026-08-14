# Testing Strategy & Test Suite Architecture

## 1. Testing Philosophy

The test suite is designed to ensure **Behavioral Invariance** while refactoring. It tests system invariants, boundary conditions, policies, and complex transactional workflows.

```
       ▲
      / \
     /   \     Integration Tests (7 Suites, 26 Tests)
    / Integration: Booking, Waitlists, Corporate Pools,
   /               Rescheduling, Payments, Attendance, Analytics
  /─────────────────────────────────────────────────────────────\
 /                      Unit Tests                               \
/   Pure Domain Policies, Math, Thresholds, Date Math, Invariants \
───────────────────────────────────────────────────────────────────
```

---

## 2. In-Memory Database Fixtures

To ensure fast, isolated, deterministic tests that run independently of developer machines:
- `tests/helpers/test-db.ts` instantiates an isolated SQLite database via `@libsql/client` per test suite run.
- Automatically pushes the exact Drizzle schema to the test database.
- Cleanly registers process exit hooks to dispose of temporary test artifacts.

---

## 3. Test Coverage Matrix

| Test Suite | File | Scenarios Covered |
| :--- | :--- | :--- |
| **Domain Policies** | `tests/unit/policies.test.ts` | Threshold checks (12h, 24h, 4h), positive/negative `hoursUntil`, unlimited credit boundary (999), date arithmetic. |
| **Booking Flow** | `tests/integration/booking-flow.test.ts` | Active membership booking, credit deduction, unlimited plan booking (no deduction), full-class waitlisting (zero credit charge), 12h free cancellation refund & FIFO waitlist promotion, <12h late cancellation forfeiture with waitlist promotion. |
| **Corporate Bookings** | `tests/integration/corporate-booking-flow.test.ts` | Corporate credit pool deductions, company member linkages, 24h free cancellation refund to pool, corporate waitlist auto-promotions. |
| **Rescheduling** | `tests/integration/reschedule-flow.test.ts` | Same-name class matching, >= 4h window validation, atomic booking swap, history recording, different-name class rejection. |
| **Membership & Payments** | `tests/integration/membership-and-payments.test.ts` | Plan subscription, payment creation, refund payment with cascading membership cancellation. |
| **Trainer & Attendance** | `tests/integration/trainer-and-attendance.test.ts` | Weekly availability scheduling, class time conflict detection, kiosk phone lookup, check-in recording. |
| **Admin Reports** | `tests/integration/admin-reports.test.ts` | Aggregation of studio KPIs, active memberships, check-ins, revenue totals. |

---

## 4. Running the Tests

```bash
# Run all tests with Vitest
npm test

# Run tests in watch mode
npx vitest
```
