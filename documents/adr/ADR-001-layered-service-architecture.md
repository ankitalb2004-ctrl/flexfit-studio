# ADR 001: Layered Service & Repository Architecture

## Status
Accepted

## Context
The legacy application placed all business logic, authorization rules, and SQL queries directly inside tRPC router mutation/query handlers. This created:
- Heavy coupling between the transport layer (tRPC) and database querying (Drizzle).
- Inability to unit-test domain logic without mocking HTTP/tRPC contexts.
- Code duplication across personal bookings, corporate bookings, reschedules, and kiosk check-ins.

## Decision
Adopt a **Three-Tier Architecture**:
1. **API / Transport Layer (`src/server/routers/`)**: Lean tRPC controllers responsible only for request routing, schema validation, and delegating to services.
2. **Domain & Service Layer (`src/server/services/`)**: Encapsulates all domain orchestration, business rule enforcement, and transaction boundaries.
3. **Data Access Layer (`src/db/repositories/`)**: Encapsulates all Drizzle ORM queries into cohesive repository modules.

## Consequences
### Positive:
- **Testability**: Domain logic can be tested in isolation using lightweight test database fixtures.
- **Maintainability**: Clear separation of concerns; changes to API contracts do not alter business logic, and changes to queries do not affect transport code.
- **Consistency**: Centralized domain error handling via `domainErrorMiddleware`.

### Negative:
- Additional indirection with separate repository files for small queries.
