# D10 — Data-driven resident wants

**Status:** Briefed
**Pillar:** One town fantasy / Georama payoff

## Problem

Wants are hardcoded per resident (`BARKEEPER_WANT_ID`, `RUST_WANT_ID`, `CAL_WANT_ID`) and all share one shape, with a cosmetic lantern reward.

## Design

- Move wants to a data table: id, resident, condition type, params, reward.
- Condition types v1: civic near building (exists), road adjacent, distance from Cave gate.
- Rewards may unlock a blueprint or a small resident perk, not only cosmetics.
- Existing saves keep working (map old ids to table entries).

## Acceptance

1. The three current wants behave exactly as before.
2. A new want can be added by data only.
3. One new condition type is playable in town.

## Out of scope

Environment pieces, new residents.
