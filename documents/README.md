# FlexFit Studio Engineering Documentation

Welcome to the technical documentation for the **FlexFit Studio** refactor. This documentation is organized into clear architectural specifications, domain models, architectural decision records (ADRs), and audit findings.

---

## Documentation Index

| Document | Purpose |
| :--- | :--- |
| **[Architecture Guide](./architecture.md)** | System topology, layered architecture (Presentation, API, Domain Services, Data Access), component responsibilities, and transaction boundaries. |
| **[Domain Models & Invariants](./domain-models.md)** | Core domain entities, state machines (Booking Lifecycle, Membership Lifecycle), business invariants, and studio policies. |
| **[Codebase Audit & Refactoring Summary](./codebase-analysis-and-audit.md)** | Detailed audit of technical debt accumulated across prior iterations, code smells identified, architectural remedies applied, and intentional quirks documented. |
| **[Testing Strategy](./testing-strategy.md)** | Test architecture, test pyramid, in-memory isolation fixtures, and regression verification suite. |
| **[ADR 001: Layered Service Architecture](./adr/ADR-001-layered-service-architecture.md)** | Decision record for decoupling fat tRPC mutation handlers into domain services and repositories. |
| **[ADR 002: Atomic Transactions & Concurrency](./adr/ADR-002-atomic-transactions-and-data-integrity.md)** | Decision record for wrapping multi-step state transitions in SQLite database transactions. |
| **[ADR 003: Centralized Policy Engine](./adr/ADR-003-centralized-policy-engine.md)** | Decision record for consolidating business constants, refund windows, and calculation logic. |
| **[ADR 004: Corporate vs. Personal Bookings](./adr/ADR-004-corporate-credit-pools-vs-personal-memberships.md)** | Decision record on managing enterprise credit pools versus personal subscription memberships. |

---

## Architectural Principles

1. **Strict Behavioral Invariance**: 100% parity with existing API inputs, outputs, errors, routes, and edge cases.
2. **Layered Separation of Concerns**: Clear separation between transport (tRPC routers), business rules (Domain Services), and database queries (Repositories).
3. **Transactional Atomicity**: All state transitions modifying multiple records (e.g., booking + credit deduction, cancellation + waitlist auto-promotion, payment refunds) run within atomic database transactions.
4. **Defensible Structure**: A clean, modular TypeScript codebase that is easy to onboard, maintain, and extend.
