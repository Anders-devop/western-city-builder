# Chapter 1: "The Restoration of Dustwell"

Phase 1 kickoff. Doc only: no code changes yet. Source: `roadmap.md`, Phase 1.

## Premise (one paragraph)

Dustwell lost its water and most of its people in one dry summer. The well went bad, the riders left, and the ones who stayed keep their heads down. The player arrives with a pack and a revolver and rebuilds the town one building at a time. The water comes back when the town is strong enough to hold it.

## Antagonist

**Lars Larsen**, a gang boss who works from the old mine under the canyon. They cut the spring to force the town to sell its land. They are not a monster. They believe the town is already dead and want to buy it cheap.

- Shown first as a name on a wanted poster (Wanted board).
- Seen as a rider at the edge of town (Forage, mid-chapter).
- Met face to face at the final dive.

## Five beats

Each beat is tied to a town milestone, not to a cutscene. Story text is short: one or two lines of talk, then the player goes back to building.

| # | Beat | Trigger (milestone) | What changes |
|---|------|---------------------|--------------|
| 1 | **Arrive** | Game start | Mae explains the loop in three lines. Dustwell has no water. |
| 2 | **First fire** | Town Rank "Stirring" (first tier) | The saloon lights up. Residents start talking about the well. |
| 3 | **The canyon boss** | Cave region 1 cleared (floor 9 boss) | Lars Larsen's rider is found dead with a map. The mine is marked. |
| 4 | **The water returns (partly)** | Town Rank "Settled" | The well runs for one hour a day. Wish scenes unlock for the water crew. |
| 5 | **The final dive** | Town Rank "Flourishing" + Cave region 1 final boss | Lars Larsen is beaten in the mine. The spring returns to town. |

Beat 4 is a partial win on purpose. It gives the player a reason to keep building after the first big moment.

## Milestone gating

- Cave regions and story beats are unlocked by Town Rank, so building is required, not optional. This matches the Georama-to-dungeon dependency in the roadmap.
- Town Rank stays hidden on the HUD. Townsfolk hint at the tier in natural dialogue, using tier words and vibe lines, never digits (already built in `residentTownHint`).
- Beat triggers read from existing state: building counts, wishes done, population, and boss floors cleared. No new save fields in this phase unless a beat needs one.

## Ending

The spring runs. Lanterns go up on every porch. The saloon plays the music at full volume. Residents in the square at night. The player keeps the revolver and can return to the Cave; the ending is a change in Dustwell, not a credits roll.

## Wish arcs (3 to 4 new residents)

Each resident gets 2 to 3 wishes that follow the chapter:

- **Water crew lead**: wants a well house (beat 4), then a water tower as the reward for their last wish.
- **The rider's sister**: wants her brother's map copied (beat 3), then a grave marker.
- **The schoolteacher**: wants a bell (beat 2), then a room for the children (beat 5).

Wishes stay data-driven (`src/game/data/wants.ts`). This phase adds content, not new wish systems.

## Decisions (settled by Anders)

1. **Villain: Lars Larsen.** Replaces the working name everywhere in this doc.
2. **Chapter length: 3 to 4 hours total.** This is longer than the roadmap's 2 to 3 hour gate. The outline above is about 90 minutes, so it needs more beats, more wishes, and more Cave floors before the gate can pass. Next revision: add beats between 2 and 4, and split beat 5 into two (the rider trail, then the mine).
3. **Water length (what "beat 4" asked):** after beat 4 the well runs by day only. The day-to-night loop is 12 real minutes (`townTime.ts`), so daytime is about 6.6 minutes per cycle. At night the town goes dry unless the water tower is built.
4. **Water tower:** a reward from the water crew's wish arc (decided by Anders). It stores water and keeps the town running at night. It stays as a landmark after beat 5, when the spring runs all day and night.

## Gate (from roadmap)

A full playthrough takes 3 to 4 hours and the ending lands. (Anders set 3 to 4 hours; roadmap.md still says 2 to 3 and should be updated.) If the story does not carry, stop adding chapters and deepen Dustwell instead.
