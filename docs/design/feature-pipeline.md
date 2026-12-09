# Feature pipeline

Updated: 2026-12-06 · main at **v1.47.0** · open PRs: #125, #127

## Stages

`Concept` → `Briefed` → `Assigned` → `In PR` → `Playtest` → `Live`

Only **one** major gameplay feature should be *Assigned* at a time unless the work is non-overlapping (e.g. UI skin + dungeon-only, or **explicit parallel playtests**).

## In flight

| Item | PR | Notes |
|------|-----|-------|
| Third Regular **Vera** (home hangout) | #125 | Open; **merge conflicts** with main — needs rebase before playtest |
| WES-145 fix tiny outdoor Barkeeper/Smith duplicate sprites | #127 | Open; clean, ready for phone playtest |

Everything else previously listed as in flight has shipped (see below). Each merge is followed by a `Bump ship version` PR.

## Live on main (v1.47.0)

| Area | What shipped | PRs |
|------|--------------|-----|
| Dungeon / forest | OUT gate + Continue in-run, combat UX, Cave necessity, depth/continue/fog/minimap, Forest dens + coyotes, day/night forage, Watchtower scout ping, Cave engine + campfire night | #7, #12, #13, #26, #33, #53, #94 |
| Town rest / build | Campfire full rest, sleep to Day/Evening/Night (advances construction), Build UI clarity, Homestead bed, paint, rotate/relocate, demolish / sell-back, phone place UX | #14, #43, #70, #74, #75, #10, #108, #83 |
| D1 | Saloon Board shared UI | #16 |
| D2 | First-run guidance (coach marks, Mae greets) | #17 |
| D3 | Saloon passers-by until a Regular has a cabin; Regular Rust; second dwelling + Regular Cal | #47, #102 |
| D4 | Interior verbs (Stash browse, Mae desk tip, Saloon sip) | #49 |
| D5 | Dusk / evening / night tint; later dark night + lights | #25, #28 |
| D6 | Wanted scrap board (soft Cave jobs) | #55 |
| D7 | Workshop craft bench (watch, torch, Cave pitch-black, moon Night, wall lanterns), Craft Board tile grid | #100, #112 |
| D8 / A5 | Balance pass: Cave loop, Wanted payoffs, slower Lure C | #59 |
| WES-23 Lure C | Winner shipped as ship-gate (slow day-aware build, ops buildings, routines); visible beats; Tier-2 upgrades | #38, #84, #65 |
| Citizens | Job x time-of-day routines, Day indoor ops + evening bed sleep (WES-144), shared walk collisions (WES-129), wants v1 + Cal multi-want, craft to wants wire | #76, #126, #117, #80, #121, #109 |
| Economy / trade | Barkeeper food and drinks, interior trader shops, Regular porch swaps (Rust, Cal), blueprint scraps | #71, #97, #124, #82 |
| Caravan | Arrival fantasy, site park + pathing, covered wagon | #90, #96, #110 |
| Town feedback | Smith Tip + Edge, prosperity meter + Mae report, roads-matter tip + heal (WES-132) | #104, #105, #120 |
| Camera / phone | Fullscreen cover cam, screen-center lock, floating A | #87, #92, #32 |

### WES-23 variants (closed)

Lure C won the three-way playtest and shipped. Lure A (#20) and Lure B (#24) were closed unmerged; #23 was closed unmerged and replaced by the ship-gate PR #38.

## Next wave

No briefed items are assigned. Candidates, in rough order:

| Item | Notes |
|------|-------|
| Land #125 (Vera) | Rebase, then playtest |
| Land #127 (sprite dupes) | Playtest, merge |
| Stale branches cleanup | ~90 old remote `cursor/*` branches |
| Relic shrine | Still concept-only; not in code |

## Dark Cloud 2 comparison wave (approved 2026-12-09)

Ship as separate small PRs, in this order:

| # | Item | Brief | Stage |
|---|------|-------|-------|
| 1 | Weapon growth + revolver | `concepts/D8b-weapon-and-revolver.md` | In PR #136 |
| 2 | Data-driven resident wants (replace hardcoded want ids) | `concepts/D10-wants-data-driven.md` | Briefed |
| 3 | Fishing | `concepts/D9-fishing.md` | In PR |
| 4 | Environment pieces (trees, water) for wishes and scenery | not briefed | Concept |
| 5 | Depth beyond floor 7 (floors 9 / 11, next milestones) | `concepts/D12-depth-past-seven.md` | In PR |
| 6 | More discovery-gated blueprint scraps | `concepts/D11-discovery-scraps.md` | In PR |
| 7 | Menu creep audit (Boards, Build yard) | `menu-audit.md` | In PR (Mae menu fixed, rest listed) |

## Concept backlog (not briefed yet)

- Relic shrine (spend relics for permanent tiny perk)

Shipped from the old backlog: caravan visitor (#90, #96), Watchtower scout ping (#53), road plaza bonus (#120), coyote dens (#33).

## Phase C (gated)

Second biome, second town, tools/gear crafting depth, multiplayer — only after Dustwell feels alive.
