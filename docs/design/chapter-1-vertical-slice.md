# Chapter 1 vertical slice

Plan for turning Chapter 1 ("The Restoration of Dustwell") into a polished 1 to 2 hour slice, then testing it with outside players. Builds on `story-chapter-1.md`, `pillars.md`, and `art-style.md`. Doc only, no code.

## Goal

A player who has never seen the game can start a save, finish Chapter 1, and say what they liked, with no stuck point and no confusing text. Breadth is frozen until the slice passes an outside playtest.

## Core loop (tightened)

Cave run, bring materials back, build something, see the town react. Every trip ends in a visible payoff.

- A Cave trip ends with a summary: what came back, and which building or want it unlocks.
- Every build or upgrade gives a visible change in town (sprite swap, lantern, or a resident line).
- Fishing, scenery and wants stay, but each one must point back to the loop, not sit beside it.

## Systems: keep, cut, freeze

| System | Decision | Why |
|---|---|---|
| Cave floors, forage, revolver | Keep | Core of the loop |
| Build menu, craft bench, Smith | Keep, simplify copy | Used every trip |
| Wants (data-driven) | Keep | Character arcs run through them |
| Fishing, scenery | Keep, freeze new content | Works; no new variants in the slice |
| Calendar and prosperity meter | Keep, hide numbers | Already hidden on HUD |
| New resident types, new regions | Freeze | Not needed for Chapter 1 |
| Tailor move to Trading Post | Freeze | Open question for Anders, no slice impact |
| Debug menu redesign | Freeze | Dev tool, not player-facing |

## Character arcs (one per main NPC)

Each arc has one landing moment, shown through a wish completion or a story beat.

- **Mae**: the colleague who arrived first. Arc: from brisk to proud of the town. Landing: the campfire, after the first saloon light.
- **June** (the rider's sister): arc: from searching for her brother to a grave marker. Landing: the grave marker, placed by the player.
- **Rust and Cal**: arc: the water crew. Landing: the water tower, which keeps the town awake at night.
- **Schoolteacher**: arc: a bell, then a room for the children. Landing: children in the square.
- **Lars Larsen**: arc: from a name on a poster to the mine boss who believes the town is already dead. Landing: the final dive.

Writing rule: one line per beat in each character's own voice. No checklist text in dialogue.

## Story beats (remaining work)

Beats 1, 2, 5 and 6 are shipped as cutscenes (`storyBeatScenes.ts`). The rest:

- Beat 3, the rider's trail: play after 3 Forage trips, and the rider's map is found at the forage spot. Shipped.
- Beat 4, the canyon boss: Cave floor 9 clears. Needs final text.
- Beat 7, the mine's secret: Cave floor 11 clears. Needs final text.
- Beat 8, the final dive: Lars Larsen's fight and the ending. Needs boss and cutscene.
- June's sister wish (map copy, grave marker): not built. Needs data in `wants.ts` and camp residents.

## Art and sound direction

- Art: one palette for the slice. Warm sunset tones with chunky pixel sprites, in line with `art-style.md`. Keep the JRPG panels. Replace placeholder sprites only in the town, the Cave entrance and the three main NPCs.
- Sound: keep the procedural audio (`src/game/audio/`). Write one short main theme for the town (optimistic Western), and one for the Cave.
- Screenshot test: the title screen and the town at dusk should look distinct from any other build-sim game.

## Game feel (juice)

Cheap changes that players notice more than content:

- Hit-stop and a brief screen shake on revolver shots.
- Build placement: a small squash-and-settle animation when a building lands.
- Menus: snappy open and close, with no lag on tap.
- Lantern lighting: a short fade when the town goes to night.

## Polish and bug pass

- Remove or reword any line that a playtester reads twice.
- No dead ends: every menu has a clear next step or a way back.
- Check each beat and each wish completes on a fresh save and on a mid-game save.
- Run the Playwright probes (`window.__DUSTWELL__`) on the slice path before each playtest.

## Outside playtest plan (5 players)

1. Pick 5 players who have not seen the game. Friends or community members, not project members.
2. Each plays on a phone from a fresh save, with no coaching. Record screen and audio if they agree.
3. Watch and write down: where they stop, what they read twice, what they try that does nothing.
4. Ask three questions after: what did you do first, what did you want to do next, what would you tell a friend.
5. Turn the notes into PRs, one per issue, in the order they came up.

Success: at least 4 of 5 finish Chapter 1 within 2 hours, and no stuck point appears in more than 1 of 5 sessions.

## Tasks (each sized to one PR)

Order matters. Each task merges to `dev` before the next one starts.

1. Write the Chapter 1 script for beats 4, 7 and 8, and Lars Larsen's lines (doc only).
2. Add the post-Cave trip summary (what came back, what it unlocks).
3. Add the build-placement squash animation.
4. Add revolver hit-stop and screen shake.
5. Build June's sister wish (map copy, grave marker) in `wants.ts`.
6. Schoolteacher wishes: bell, then children's room.
7. Mae's campfire arc line, one per beat.
8. Art pass 1: town palette and sunset lighting. (done in PR, dusk palette warmed)
9. Art pass 2: Mae, June, Lars Larsen sprites. (done: Mae shawl, June bandana and braids, npc-lars texture; Lars is not spawned yet)
10. Sound: town theme and Cave theme. **Done** (main themes "Dustwell" and "Into the Canyon" open every arrival; shuffle follows).
11. Beat 4 cutscene (canyon boss).
12. Beat 7 cutscene (mine's secret).
13. Beat 8 final dive and ending.
14. Polish pass: copy, dead ends, fresh-save and mid-save runs.
15. Outside playtest: run it, then file the issues as PRs.

## Out of scope for the slice

New regions, new buildings, new resident types, the tailor move, the debug menu, and the refactor (GameState.ts split and debug helper move). The refactor is a separate plan.
