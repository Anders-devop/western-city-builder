# Feature pipeline

Updated: 2026-12-03 (Europe/Copenhagen) ~21:45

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
| WES-23 | **Lure three-way playtest** (Anders confirmed — actively testing) | **A / B / C prototypes — no winner** | Project `docs/wes-23-lure-three-way-playtest.md` |

### WES-23 variants (three builders → three prototype PRs)

| Track | Fantasy | Collapse? |
|-------|---------|-----------|
| **Lure A** | Catalog places **finished** building; resident moves in when conditions met | Wait for Game testing comparison |
| **Lure B** | **Sized lot** only; specialist arrives and builds | Wait for Game testing comparison |
| **Lure C** | Catalog stakes **site**; player gathers; resident finishes | Wait for Game testing comparison |

Do **not** pick a winner, merge one rule to live, or collapse the pipeline until Game testing compares all three. Fun-recommendation single verdict stays **suspended**.

## Next wave (after merges / after lure pick)

| ID | Concept | Priority | Agent |
|----|---------|----------|-------|
| D2 | First-run guidance (phone discoverability) | High | Gameplay implementer |
| D3 | Saloon Regular (2nd NPC when Saloon exists) | High | Gameplay implementer |
| D4 | Interior verbs (stash browse / saloon sip) | Medium | Gameplay implementer |
| D5 | Dustwell dusk tint (day/evening/night feel) | Medium | UI + light gameplay |
| D6 | Wanted scrap board (soft dungeon jobs) | Medium | Gameplay implementer |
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
