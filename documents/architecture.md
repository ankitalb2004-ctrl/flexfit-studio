# System Architecture Guide

## 1. Executive Overview

FlexFit Studio is a gym management platform providing membership management, class booking, waitlisting, front-desk kiosk check-ins, corporate credit pools, and financial reporting.

Prior to refactoring, the codebase suffered from architectural fragmentation: business logic was directly embedded into tRPC routers, state mutations lacked atomic transaction boundaries, and domain rules were duplicated across multiple endpoints.

The refactored architecture establishes a **Clean, Layered Architecture** with strict boundaries between Presentation, API Transport, Domain Services, and Data Access.

```
┌─────────────────────────────────────────────────────────────┐
│                    Presentation Layer                       │
│  - Next.js 15 App Router (`src/app/*`)                      │
│  - React 19 Client & Server Components                     │
│  - Shared UI Components (`src/components/*`)                │
└─────────────────────────────┬───────────────────────────────┘
                              │ tRPC React Query Client
┌─────────────────────────────▼───────────────────────────────┐
│                    API Transport Layer                      │
│  - tRPC v11 Routers (`src/server/routers/*`)                │
│  - Cookie Session Context (`src/server/trpc.ts`)            │
│  - Zod Input & Output Validation                            │
│  - Centralized Domain Error Middleware                      │
└─────────────────────────────┬───────────────────────────────┘
                              │ Delegates to Services
┌─────────────────────────────▼───────────────────────────────┐
│                   Domain & Service Layer                    │
│  - Domain Services (`src/server/services/*`)                │
│    ├── BookingService                                       │
│    ├── CorporateBookingService                              │
│    ├── RescheduleService                                    │
│    ├── MembershipService                                    │
│    ├── ClassService                                         │
│    ├── CompanyService                                       │
│    ├── TrainerService                                       │
│    ├── AttendanceService                                    │
│    ├── AdminReportService                                   │
│    ├── NotificationService                                  │
│    └── AuthService                                          │
│  - Domain Policies & Constants (`src/server/domain/policies`)│
│  - Typed Domain Errors (`src/server/domain/errors.ts`)      │
└─────────────────────────────┬───────────────────────────────┘
                              │ Queries & Mutations (Atomic Tx)
┌─────────────────────────────▼───────────────────────────────┐
│                     Data Access Layer                       │
│  - Data Repositories (`src/db/repositories/*`)              │
│  - Drizzle ORM Schema (`src/db/schema.ts`)                  │
│  - LibSQL SQLite Engine (`src/db/index.ts`, `src/db/types`) │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Layer Responsibilities

### Presentation Layer (`src/app/`, `src/components/`)
- **Routing & Rendering**: Next.js App Router handles server and client components.
- **Client State**: `@trpc/react-query` manages remote server state, query caching, and mutations.
- **Components**: Reusable, typed UI components with zero `any` types.

### API Transport Layer (`src/server/routers/`, `src/server/trpc.ts`)
- **Protocol Management**: Exposes type-safe RPC endpoints to the frontend.
- **Authentication & Authorization**: `publicProcedure`, `protectedProcedure`, `staffProcedure`, and `adminProcedure` enforce role access.
- **Error Interception**: `domainErrorMiddleware` intercepts strongly typed `DomainError` instances thrown by the service layer and transforms them into corresponding `TRPCError` HTTP responses.
- **Lean Controllers**: Routers contain zero SQL queries and zero business calculations; they validate inputs and delegate directly to domain services.

### Domain & Service Layer (`src/server/services/`, `src/server/domain/`)
- **Business Orchestration**: Contains the core domain workflows of the gym (e.g. booking validation, credit deductions, waitlist promotions, schedule conflict checking).
- **Atomic Operations**: Wraps complex multi-step updates inside database transactions.
- **Policy Engine**: Centralizes gym rules (cancellation thresholds, reschedule rules, unlimited credit thresholds) into pure functions.

### Data Access Layer (`src/db/repositories/`, `src/db/schema.ts`)
- **Query Encapsulation**: SQL queries, table joins, aggregations, and updates are modularized into dedicated repository objects (`bookingRepo`, `membershipRepo`, `classRepo`, etc.).
- **Transaction Compatibility**: Every repository function accepts `DbOrTx`, allowing it to run within an active transaction or standalone.

---

## 3. Transaction Boundaries & Data Consistency

In a gym booking system, operations that modify multiple tables must be atomic:

### A. Booking a Class
```
[Start Transaction]
  ├── Verify Class exists, is not cancelled, and starts in future
  ├── Verify User does not already have an active/waitlisted booking
  ├── Check Active Membership & credit balance
  ├── Check Class capacity vs current booked count
  ├── INSERT into bookings (status = isFull ? 'waitlisted' : 'booked')
  └── IF confirmed & not unlimited THEN UPDATE memberships (creditsRemaining - cost)
[Commit Transaction]
```

### B. Cancelling a Personal Booking
```
[Start Transaction]
  ├── Verify Booking exists and belongs to user (or actor is Staff)
  ├── Check Free Cancellation Policy (startsAt - now >= 12 hours)
  ├── UPDATE booking status to 'cancelled'
  ├── IF eligible for refund THEN UPDATE memberships (creditsRemaining + cost)
  └── IF confirmed spot was freed:
        ├── SELECT oldest waitlisted booking for class (FIFO)
        └── IF next member found:
              ├── UPDATE next booking (status = 'booked', creditsUsed = cost)
              └── IF not unlimited THEN UPDATE next member credits (credits - cost)
[Commit Transaction]
```

### C. Rescheduling a Booking
```
[Start Transaction]
  ├── Verify original booking is active & >= 4 hours before start
  ├── Verify target class has same name, is future, and not cancelled
  ├── Check target capacity (isFull ?)
  ├── INSERT new booking (status = isFull ? 'waitlisted' : 'booked', creditsUsed = original.creditsUsed)
  ├── UPDATE original booking (status = 'cancelled')
  └── INSERT record into reschedules table
[Commit Transaction]
```

---

## 4. Directory Structure Rationale

```
src/
  ├── app/                  # Next.js App Router pages and layouts
  ├── components/           # Reusable client components & feature modals
  ├── db/
  │   ├── schema.ts         # Drizzle table definitions & types
  │   ├── index.ts          # LibSQL database connection
  │   ├── types.ts          # DbClient, DbTransaction, DbOrTx types
  │   └── repositories/     # Modular data access query modules
  ├── lib/
  │   ├── format.ts         # Formatting utilities (currency, dates)
  │   ├── password.ts       # Secure scrypt hashing and verification
  │   └── trpc.ts           # Client-side tRPC React Query bindings
  └── server/
      ├── trpc.ts           # tRPC initialization, context & error middleware
      ├── domain/           # Pure domain policies, types & errors
      │   ├── policies.ts   # Business constants & threshold calculations
      │   ├── errors.ts     # Domain error hierarchy
      │   └── types.ts      # Shared domain interfaces
      ├── services/         # Business logic services
      └── routers/          # Declarative tRPC API endpoints
```
