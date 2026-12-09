# Dustwell roadmap: the Dark Chronicle shape

Written 2026-12-09, main after PR #158. Design reference: Dark Cloud 2 (Dark Chronicle). This is a plan and a set of bets, not a promise. Each phase ends with a **gate**: a phone playtest question that must be answered "yes" before the next phase starts.

## What Dark Chronicle actually is (the structure we copy)

Dark Chronicle is a loop of five parts that feed each other:

1. **Dungeon dive** gives materials, blueprint scraps, relics and weapon growth.
2. **Georama** turns those materials into a rebuilt town. Residents have *wishes* ("a well near my house") that tell you what to build and where.
3. **Rebuilt town pays back**: new shops, perks, story beats, and the next dungeon opens.
4. **Chapters**: each chapter is a different place with its own look, boss and story reveal. The town you rebuild is the chapter's emotional anchor.
5. **Side systems** give a reason to wander between dives: fishing, inventions, gear growth, collection.

Dustwell already has the skeleton of 1, 2 and part of 5. It does **not** yet have 3 (a payoff that changes the game) or 4 (any chapter structure). That gap is the roadmap.

## Where we are today

Shipped and playable: one town with free building, roads, paint and scenery; wishes from Rust, Cal and the barkeeper (data driven); a Cave with milestone bosses at floors 3/5/7/9/11, relic caches and blueprint scraps; the starting revolver with Smith tune-ups; fishing; a torch and craft bench; routines for citizens; JRPG art pass; procedural music; tap-to-interact; dialogue box.

Honest read: the **moment-to-moment loop is close to done**. What is missing is **direction**. After floor 11 and the last blueprint there is no goal, no story, and no change in the world when you finish a wish. A player has about one evening of content and no reason to return.

## Pillars that stay, and the one we must reopen

Kept: phone thumb loop, materials as currency of hope, Cave must matter, unclear verbs are not allowed.

**Reopen: "One town fantasy."** Dark Chronicle's chapters need more than one place. Our proposal is not a second *town to manage*, but a second *frontier stop* that is smaller (4 to 6 buildings), and Dustwell stays the home base you return to. This is the biggest design decision in the plan and is Anders' call (see Decision 1).

## Not copied on purpose

Time travel and the two protagonists; Ridepod and its parts; weapon durability, thirst and the whole "weapon dies" economy; golf; the photo-to-invention system as written; monster transformation and Mon-Mon-style collection; free 3D placement and its camera problems; 40-hour length; voice acting; mini-games that need new input schemes (the thumb loop stays: stick plus tap).

Why: each of these costs a whole subsystem and a lot of art, and none of them is what makes the loop feel good. Revisit only if the earlier phases hold up.

## Phase 0. Make what exists stick (1 to 2 weeks of PRs)

**Goal:** a new player understands the loop in five minutes, and a returning player has a reason to open the game tomorrow.

- First-session pass on phone at 390x780: first 5 minutes recorded and trimmed (dialogue length, menu depth, "what do I do now" moments).
- **Town Rank / Prosperity, kept hidden**: no number on the HUD (decided by Anders). The score rises with buildings, wishes and population, and townsfolk hint at it in natural dialogue when asked ("How is the town doing?"), using tier words and vibe lines, never digits. Mae already answers this way; other residents still to do.
- **Wish feedback**: finishing a wish gets a small scene (resident walks to it, line of dialogue, tiny perk toast). Dark Chronicle's best feeling is "they love it".
- Save safety: versioned save migrations and an export/import string (a lost save on a phone browser will kill the project more reliably than any bug).
- Perf check on a mid-range phone (baked art, many NPCs, Cave fog).
- Cleanup: stale branches (87 listed in project files), docs/feature-pipeline refresh, `GameState.ts` split plan (about 6k lines is the biggest technical risk to every later phase).

**Gate:** three people who have never seen it can say what to do after 5 minutes without being told.

## Phase 1. Chapter 1: "The Restoration of Dustwell" (3 to 5 weeks)

**Goal:** give Dustwell a beginning, middle and end. Turn the current sandbox into one complete chapter, as Dark Chronicle's first town does.

- **Story spine** (minimal text, JRPG style): something took Dustwell's people and water. One antagonist, one mystery, five story beats tied to town milestones, not to cutscene length. Example beats: arrive, first fire, first canyon boss, the water returns, the antagonist's gang is revealed, final dive.
- **Milestone gating**: town rank unlocks Cave regions and story beats, so building is required, not optional (the Georama-to-dungeon dependency).
- **Wish expansion**: 3 to 4 more residents, each with a short personal arc of 2 to 3 wishes (data-driven table is already in place, so this is mostly content).
- **A real final boss** at the bottom of Cave region 1, and an ending sequence that visibly changes Dustwell (lights, crowd, music).
- **Cave variety within the chapter**: 3 floor "themes" (mine, dry riverbed, hideout) with distinct art tiles and one new enemy each, instead of one canyon texture.
- **Gold/economy pass**: sell and buy loop so materials have more than one use.

**Gate:** a full playthrough takes 2 to 3 hours and the ending lands. If the story does not carry, stop adding chapters and deepen Dustwell instead.

## Phase 2. Gear that grows (2 to 3 weeks, can overlap late Phase 1)

**Goal:** the revolver tiers (already shipped) become a real growth system, which is Dark Chronicle's weapon build-up without its durability pain.

- **Weapon XP and traits**: each weapon gains levels from use and has 2 to 3 slots for traits (crit, burn, longer range) found as blueprint scraps and rewards. No decay.
- **Second and third weapon types**: a melee line (the current attack) and one more (shotgun or lasso/whip) with distinct feel. Hard cap at three types.
- **Smith as the gear hub**: tune-up board becomes a proper grid of upgrades paid in Cave materials, with a visible "what next" path.
- **Armor/hat slot** with simple stats and visible sprite change (cheap and very readable).
- **Boss design pass**: bosses test the new options (kiting with the gun, shield-break with melee).

**Gate:** two different players build two noticeably different loadouts.

## Phase 3. Chapter 2 and a second place (4 to 6 weeks)

**Goal:** prove the chapter structure repeats. Only start if Phase 1's gate passed.
- **Train station idea (Anders, later quest line):** a station built in Dustwell is the first step toward linking to other towns. Each later quest opens one connection. Design only for now; ties into the "one town or a network" decision below.

- **Second frontier stop** (suggested: a mining camp or river crossing), small and quickly rebuilt (4 to 6 buildings), with its own palette and residents. Dustwell remains reachable by a travel menu (map screen, not an overworld).
- **Second biome Cave** with new tileset, 3 new enemies, a new milestone boss, and a new material that matters back in Dustwell.
- **Cross-town effects**: things built in Dustwell help the new stop and vice versa (caravan trade, shared stash), to reward the whole network and avoid a reset feeling.
- **Chapter 2 story**: widens the mystery from Chapter 1, ends on a hook.

**Gate:** playtesters report wanting chapter 3 rather than feeling "more of the same".

## Phase 4. Inventions and side systems (3 to 4 weeks, interleaved)

**Goal:** the Atla-style "tinker" layer, adapted to a phone and to our setting.

- **Tinker Workshop inventions**: combine two Cave finds or scraps into a small gadget that changes the town (an auto-pump that boosts the well, a windmill that powers lights, a scarecrow that keeps coyotes off the road). Replaces photo-capture with something a thumb can do: pick two items, preview, craft.
- **Fishing growth**: fish species, rare catches that feed inventions and wishes, a few records.
- **Collection screen**: relics, fish, scraps, residents met. Cheap to build, gives completionists a target.
- **Relic shrine** (existing concept): spend relics for tiny permanent perks.
- Keep each system under about 400 lines of rules + data tables; if one balloons, cut it.

## Phase 5. Endgame and replay (2 to 3 weeks)

- **Bottomless canyon**: endless floors past the last milestone with scaling bosses and a leaderboard-free personal best. This is our cheap analog to Dark Chronicle's secret dungeons.
- **Hard mode / New Game Plus**: keep gear and rank, reset towns; adds a few exclusive wishes.
- **Post-game wishes** and a last town beautification goal (full prosperity).
- Polish: audio, achievements, a final art pass.

## Priority view

| Priority | Item | Why |
|----------|------|-----|
| P0 | Save versioning and export | One lost save ends a phone game |
| P0 | Town rank + wish feedback | Gives every later system a payoff |
| P0 | Story spine and ending for Dustwell | Without it, nothing else matters |
| P1 | Cave themes and a real final boss | The Cave must keep surprising |
| P1 | Weapon traits + 1 more weapon | Growth keeps dives meaningful |
| P2 | Second town and biome | High value but 5x the content cost; only if P0/P1 land |
| P2 | Inventions | Charming but optional; build after chapter structure proves itself |
| P3 | Endgame, NG+, collection | Only after the above |

## Honest risks

1. **Content, not code, is the bottleneck.** Every chapter needs art, text, enemies and balance. The data-driven tables help, but a second town is roughly the cost of the whole current game. Plan for it to be smaller than you want.
2. **Scope drift toward Dark Chronicle parity.** The pillars already say no. The real danger is "just one more system". Rule: no new system starts before the previous phase's gate passes.
3. **Story on a phone with minimal text.** Wanting JRPG feel and minimal text pull against each other. Mitigation: story told through town changes and short, natural NPC lines, not exposition.
4. **Technical debt.** `GameState.ts` (about 6k lines) and `TownScene` (about 2.4k) will slow every phase. Budget a split before Phase 1 gets deep.
5. **Procedural art and audio ceiling.** Everything is baked in code with no asset files. That keeps previews cheap but caps visual variety for new biomes. Accept it, or decide to add real art for Chapter 2 (Decision 2).
6. **Playtest loop speed.** Quality depends on Anders testing on his phone. Keep PRs small and previewable, one feature per thread, as today.
7. **Solo-taste bottleneck.** Direction rests on one player's feel. Get two or three outside playtesters before Phase 3.

## Decisions needed from Anders

1. **One town or a small network?** Keep Dustwell as the only town forever (plan: deepen it, skip Phase 3) or allow a second small stop in Phase 3. Recommendation: decide after Phase 1's gate, but design Phase 1 so it does not block either.
2. **Art strategy for Chapter 2.** Keep procedural baked art, or commission/generate real sprites. Recommendation: stay procedural through Phase 2 and revisit.
3. **Story tone.** Light and hopeful (current music direction) or a darker mystery. Recommendation: hopeful frame, one real menace.

## Suggested next three threads

1. Town Rank hints in townsfolk dialogue (no HUD number) + wish completion scenes (Phase 0).
2. Save versioning and export/import (Phase 0).
3. Story spine doc: five beats, antagonist, ending, in `docs/design/story-chapter-1.md` (Phase 1 kickoff, doc only).
