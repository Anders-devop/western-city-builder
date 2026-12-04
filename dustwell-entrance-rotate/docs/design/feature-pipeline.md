# Feature pipeline

Updated: 2026-12-03 (Europe/Copenhagen) ~23:55

## Stages

`Concept` → `Briefed` → `Assigned` → `In PR` → `Playtest` → `Live`

Only **one** major gameplay feature should be *Assigned* at a time unless the work is non-overlapping (e.g. UI skin + dungeon-only, or **explicit parallel playtests**).

## In flight (do not start competing town work)

| Item | PR | Notes |
|------|-----|-------|
| Campfire full rest + Build UI clarity | #14 | First-build gate; rest replaces passive town heal |
| Dungeon combat UX + cave necessity | #13 | Forest soft-cap; Mae pushes Cave |
| Dungeon OUT portal + Continue in-run | #12 | Removes FLEE |

**Designer recommendation:** playtest merge order **#12 → #13 → #14** (dungeon leave/continue first, then combat/economy, then town rest ritual).

## Active design assignment

| ID | Concept | Status | Artifact |
|----|---------|--------|----------|
| D1 | Shared visual language (*Saloon Board*) | **In PR #16** — playtest | `cursor/d1-saloon-board-ui-5c89` |
| WES-23 / A1d | **Georama lure** | **Anders confirmed Lure C** — hold raw #23; ship-gate polish | Project `docs/lure-c-post-confirm-consult.md` + `wes-23-lure-three-way-result.md` |

### WES-23 variants (prototypes)

| Track | Fantasy | Rank / next |
|-------|---------|-------------|
| **Lure A** #20 | Catalog places **finished** building; resident moves in | 3rd — **close/cancel** (keep toast polish for hybrid backlog) |
| **Lure B** #24 | **Sized lot** only; specialist builds | 2nd — **close/cancel** (keep checklist explicitness for hybrid) |
| **Lure C** #23 | Catalog **scaffold** → gather → resident finishes | **Winner** — **do not merge raw**; open ship-gate PR (slow day-aware build · all ops buildings · resident routines) |

Optional hybrid (not blocking ship-gate): C’s site+actor + B’s checklist clarity + A’s toast polish timed after a construction stage.

## Next wave (after merges / after Lure C ship-gate)

| ID | Concept | Priority | Agent |
|----|---------|----------|-------|
| D2 | First-run guidance (phone discoverability) | High | Gameplay implementer |
| D3 | Saloon Regular (2nd NPC when Saloon exists) | High | Gameplay implementer |
| D4 | Interior verbs (stash browse / saloon sip) | Medium | Gameplay implementer |
| D5 | Dustwell dusk tint (day/evening/night feel) | Medium | UI + light gameplay |
| D6 | Wanted scrap board (soft dungeon jobs) | **In PR** | Gameplay — town board near Cave; deliver/depth pins |
| D7 | Workshop craft bench (short buffs) | Low | Gameplay + balance |
| D8 | Balance pass from phone play | After D2–D3 | Balance agent |

## Concept backlog (not briefed yet)

- Caravan visitor at Trading Post
- Watchtower scout ping (minimap ping on enter)
- Road plaza bonus (connected roads → tiny heal or Mae tip)
- Relic shrine (spend relics for permanent tiny perk)
- Coyote dens in Forest (tiny risk nodes — feeds A6)

## Phase C (gated)

Second biome, second town, tools/gear crafting depth, multiplayer — only after Dustwell feels alive.
