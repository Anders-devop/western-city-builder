# D3 — Saloon Regular (second NPC)

**Status:** **Shipped** — passers-by #47, Regular Rust, Regular Cal #102; third Regular Vera in open PR #125  
**Pillar:** One town fantasy / Georama payoff  
**Roadmap:** A1 expansion

## Fantasy

When the Frontier Saloon stands, Dustwell gains a second voice — a regular who hangs around the bar at evening, trades canyon rumors, and makes the town feel inhabited beyond Mae.

## Design

- **Unlock:** Saloon placed.
- **Schedule:** Prefers evening/night indoors (reuse `townTime`); day may lean on a porch tile outside Saloon.
- **Talk tree (small):**
  - Greeting flavor
  - “Heard about the canyon?” → depth-goal tip (reads `GameState.depthGoalText()`)
  - “Any work?” → soft tease for D6 Wanted board (or one static bounty hint)
- **No Build yard.** Mae stays the foreman.

## Acceptance

1. No Saloon → Regular absent.
2. With Saloon → Regular findable; evening prefers interior.
3. Dialogue does not open Build.
4. Autosave unaffected beyond optional “met Regular” flag.

## Out of scope

Full quest board, more than one new NPC, combat companion.

## Touch (likely)

`TownNpc`, `InteriorScene`, `NpcDialogue` (or shared dialogue helper), `townTime`, maybe `interiors.ts` prop seat.
