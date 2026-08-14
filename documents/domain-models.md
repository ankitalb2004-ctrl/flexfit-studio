# Domain Models & Business Invariants

## 1. Domain Entities & State Machines

### A. Booking Lifecycle State Machine

A booking represents a member's reservation for a scheduled gym class.

```
                    ┌────────────────────────┐
                    │      Member Books      │
                    └───────────┬────────────┘
                                │
               ┌────────────────┴────────────────┐
               │                                 │
      [Spots Available]                   [Class Full]
               │                                 │
               ▼                                 ▼
         ┌───────────┐                     ┌────────────┐
         │  Booked   │                     │ Waitlisted │
         └─────┬─────┘                     └─────┬──────┘
               │                                 │
       ┌───────┼──────────────┐                  │
       │       │              │                  │ (Confirmed spot cancelled)
       ▼       ▼              ▼                  ▼
┌───────────┐ ┌─────────┐ ┌─────────┐      ┌───────────┐
│ Attended  │ │ No-Show │ │Cancelled│ ◄────┤ Cancelled │
└───────────┘ └─────────┘ └─────────┘      └───────────┘
```

#### Booking Invariants:
1. **Capacity Enforcement**: A class cannot have more active `booked` records than its `capacity`.
2. **Duplicate Prevention**: A user cannot hold more than one active (`booked` or `waitlisted`) record for the same class.
3. **Credit Guarantee**: A `booked` record always has `creditsUsed > 0` (unless the plan is unlimited). A `waitlisted` record always has `creditsUsed = 0` until promoted.
4. **FIFO Waitlist Promotion**: When a confirmed booking is cancelled, the waitlisted member with the earliest `bookedAt` timestamp is automatically promoted to `booked`.
5. **Promotion Billing**: Promoted members have their membership credits deducted at promotion time (capped at 0).

---

### B. Membership Lifecycle State Machine

```
   ┌───────────────┐
   │ Plan Selected │
   └───────┬───────┘
           │ Payment Confirmed
           ▼
    ┌─────────────┐
    │   Active    ├──────────────────┐
    └──┬───────┬──┘                  │
       │       │                     │
(End date reached) │ (Admin / Refund)│ (Admin freeze)
       │       │                     │
       ▼       ▼                     ▼
┌───────────┐ ┌───────────┐    ┌──────────┐
│  Expired  │ │ Cancelled │    │  Frozen  │
└───────────┘ └───────────┘    └──────────┘
```

#### Membership Invariants:
1. **Validity Window**: Active bookings can only be initiated by members with an `active` status and an `endDate >= today`.
2. **Unlimited Tier (>= 999 Credits)**: Plans offering 999 or more credits are treated as unlimited; credits are never decremented on booking and never incremented on refund.
3. **Refund Cancellation**: If a payment linked to a membership is refunded, the membership status transitions immediately to `cancelled`.

---

### C. Corporate Credit Pool Model

Companies purchase credit pools that are shared among linked employee members.

```
┌────────────────────────────────────────┐
│            Company Account             │
│  - creditPoolBalance: number           │
│  - active: boolean                     │
└───────────────────┬────────────────────┘
                    │ 1:N
                    ▼
┌────────────────────────────────────────┐
│            Linked Employees            │
│  - companyMembers (userId, companyId)  │
└───────────────────┬────────────────────┘
                    │ Books against Company Pool
                    ▼
┌────────────────────────────────────────┐
│           Corporate Bookings           │
│  - corporateBookings table             │
│  - 24h Free Cancellation Policy        │
└────────────────────────────────────────┘
```

#### Corporate Invariants:
1. **Pool Balance Sufficiency**: An employee can only book if their linked company is `active` and `creditPoolBalance >= class.creditCost`.
2. **Dedicated Booking Separation**: Corporate bookings are recorded in `corporateBookings` to isolate enterprise billing from individual subscription credits.
3. **24-Hour Cancellation Window**: Corporate cancellations require >= 24 hours notice to refund credits back to the corporate pool (vs. 12 hours for personal memberships).

---

## 2. Studio Policy Rules Matrix

| Policy | Personal Booking | Corporate Booking | Reschedule |
| :--- | :--- | :--- | :--- |
| **Free Window Threshold** | `>= 12 hours` before start | `>= 24 hours` before start | `>= 4 hours` before start |
| **Action on Eligible Cancellation** | Full credit refund to member | Full credit refund to company pool | Old cancelled, new created |
| **Action on Late Cancellation** | Spot freed, credit forfeited | Spot freed, credit forfeited | Not allowed (< 4h) |
| **Waitlist Auto-Promotion** | Yes (Oldest promoted & charged) | Yes (Oldest promoted & charged) | N/A |
| **Credit Deductions** | At booking time (0 if waitlisted) | At booking time (0 if waitlisted) | Carried over from original |
