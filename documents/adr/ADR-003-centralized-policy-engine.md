# ADR 003: Centralized Domain Policy Engine

## Status
Accepted

## Context
Studio rules were hardcoded as magic numbers and inline logic in various router files:
- `FREE_CANCELLATION_HOURS = 12` in `bookings.ts`
- `CORPORATE_FREE_CANCELLATION_HOURS = 24` in `corporate-bookings.ts`
- `FREE_RESCHEDULE_HOURS = 4` in `reschedules.ts`
- `UNLIMITED_CREDITS = 999` in `bookings.ts`

When requirements change, hunting for scattered numerical constants introduces severe risk of policy divergence.

## Decision
Extract all studio business policies, thresholds, and pure calculation helpers into a single module: `src/server/domain/policies.ts`.
Domain services and unit tests import directly from this centralized policy module.

## Consequences
### Positive:
- **Single Source of Truth**: All policy thresholds live in one place with clear docstrings.
- **Pure Functions**: Policy helpers (`hoursUntil`, `isEligibleForFreeCancellation`, `isEligibleForReschedule`, `isUnlimitedCredits`) are pure functions with 100% unit test coverage.
- **Backward Compatibility**: Legacy constants are re-exported from their historical router locations to avoid breaking external imports.

### Negative:
- None.
