# Chapter 1: "The Restoration of Dustwell"

Phase 1 kickoff. Doc only: no code changes yet. Source: `roadmap.md`, Phase 1.

## Premise (one paragraph)

The player takes a job from the town's settling office: resettle Dustwell. The old town scattered after trouble, and the empty houses were stripped of lumber and tools. The folks who stayed built a new settlement in the Cave, with a mining operation at its heart. Mae is the player's colleague on the job. She arrived a day earlier and is the first person the player meets. Together they rebuild Dustwell one building at a time.

## Antagonist

**Lars Larsen**, the boss of the Cave settlement and its mine. He took the lumber and tools when the town scattered and now runs the mine that cut the spring. He is not a monster. He believes the town is already dead and that the Cave is the future.

- Shown first as a name on a wanted poster (Wanted board).
- Seen as a rider at the edge of town (Forage, mid-chapter).
- Met face to face at the final dive.

## Beats (eight, for a 3 to 4 hour chapter)

Each beat is tied to a town milestone and plays as a short, skippable cutscene: a JRPG bottom panel, one or two lines, tap Next or Skip, then the player goes back to building. Code: `src/game/data/storyBeatScenes.ts` (lines and triggers) and `src/game/ui/StoryBeatPanel.ts`. Played ids are saved in `storyBeatsSeen`. Beat 1 is the caravan arrival (shipped in PR 197). Beats 3 and 8 stay silent until the game tracks a forage-trip count and the Lars Larsen boss.

| # | Beat | Trigger (milestone) | What changes |
|---|------|---------------------|--------------|
| 1 | **Arrive** | New save | Caravan rolls in; the job letter; Mae introduces herself as a colleague. (Shipped.) |
| 2 | **First fire** | Town Rank "Stirring" (shipped as a story line in PR 195) | The saloon lights up. Residents start asking about the well. |
| 3 | **The rider's trail** | First 3 Forage trips | A dead rider with a map to the old mine. Lars Larsen's name first appears. |
| 4 | **The canyon boss** | Cave region 1 floor 9 cleared | Lars Larsen's lieutenant falls. The mine's second floor opens. |
| 5 | **The water returns, partly** | Town Rank "Settled" (shipped as a story line in PR 195) | The well runs by day. Water crew wishes unlock. |
| 6 | **The water tower** | Water crew's last wish done | Water is stored for the night. The town can stay awake. |
| 7 | **The mine's secret** | Cave region 1 floor 11 cleared | The mine feeds the spring's pipe. Lars Larsen is planning to close it. |
| 8 | **The final dive** | Town Rank "Flourishing" + Cave region 1 final boss | Lars Larsen is beaten. The spring runs day and night. |

Beat 5 is the partial fix and beat 8 is the full one. Beat 6 gives the player a reason to keep building after beat 5.

## Milestone gating

- Cave regions and story beats are unlocked by Town Rank, so building is required, not optional. This matches the Georama-to-dungeon dependency in the roadmap.
- Town Rank stays hidden on the HUD. Townsfolk hint at the tier in natural dialogue, using tier words and vibe lines, never digits (already built in `residentTownHint`).
- Beat triggers read from existing state: building counts, wishes done, population, and boss floors cleared. No new save fields in this phase unless a beat needs one.

## Ending

The spring runs. Lanterns go up on every porch. The saloon plays the music at full volume. Residents in the square at night. The player keeps the revolver and can return to the Cave; the ending is a change in Dustwell, not a credits roll.

## Wish arcs (3 to 4 new residents)

Each resident gets 2 to 3 wishes that follow the chapter:

- **Water crew lead**: wants a well house (beat 4), then a water tower as the reward for their last wish.
- **The rider's sister** (June, shipped): arrives once the rider's map is found, camps by the campfire, wants her brother Wes's map copied (beat 3), then a grave marker (unlocks the Grave marker under Scenery). Camp residents are data: `src/game/data/campResidents.ts` plus her rows in `wants.ts`.
- **The schoolteacher**: wants a bell (beat 2), then a room for the children (beat 5).

Wishes stay data-driven (`src/game/data/wants.ts`). This phase adds content, not new wish systems.

## Decisions (settled by Anders)

1. **Villain: Lars Larsen.** Replaces the working name everywhere in this doc.
2. **Chapter length: 3 to 4 hours total.** Now eight beats, up from five. Beats 3, 4 and 7 add Cave and Forage time; the rest of the length comes from wishes and floors (see Phase 1 in the roadmap).
3. **Water length (what "beat 4" asked):** after beat 4 the well runs by day only. The day-to-night loop is 12 real minutes (`townTime.ts`), so daytime is about 6.6 minutes per cycle. At night the town goes dry unless the water tower is built.
4. **Water tower:** a reward from the water crew's wish arc (decided by Anders). It stores water and keeps the town running at night. It stays as a landmark after beat 5, when the spring runs all day and night.

## Gate (from roadmap)

A full playthrough takes 3 to 4 hours and the ending lands. (Anders set 3 to 4 hours; roadmap.md still says 2 to 3 and should be updated.) If the story does not carry, stop adding chapters and deepen Dustwell instead.
