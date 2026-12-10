/**
 * Chapter 1 story beat cutscenes (docs/design/story-chapter-1.md).
 * Each beat is a short, skippable JRPG panel played once when its state is met.
 * Beat 1 is the caravan intro (OpeningIntro), so it is not listed here.
 * Beat 3 plays after the third Forage trip. Beat 8 waits on the Lars Larsen
 * boss, which the game does not track yet, so its `when` stays false.
 */

export interface BeatFacts {
  prosperity: number;
  milestonesClaimed: readonly number[];
  waterWishDone: boolean;
  /** Forage visits so far (GameState.recordForageTrip). */
  forageTrips: number;
}

export interface StoryBeatScene {
  id: string;
  title: string;
  lines: readonly string[];
  when: (facts: BeatFacts) => boolean;
}

export const STORY_BEAT_SCENES: readonly StoryBeatScene[] = [
  {
    id: "beat2_first_fire",
    title: "First Fire",
    lines: [
      "The saloon lamps are lit again.",
      "Folks keep asking about the well. It has gone quiet.",
      "Mae: First light in this town since we got here. Let's keep it lit.",
    ],
    when: (f) => f.prosperity >= 20,
  },
  {
    id: "beat3_rider_trail",
    title: "The Rider's Trail",
    lines: [
      "A rider lies dead past the flats, a folded map in his hand.",
      "The map marks an old mine. One name is written across it: Lars Larsen.",
      "Mae: Wes went out alone. We won't be going out alone.",
    ],
    when: (f) => f.forageTrips >= 3,
  },
  {
    id: "beat4_canyon_boss",
    title: "The Canyon",
    lines: [
      "Lars's man at the canyon floor is gone. He did not go quietly.",
      "Lars sent him to keep the second floor shut. It's open now.",
      "Mae: One down. That mine is bigger than the map shows.",
    ],
    when: (f) => f.milestonesClaimed.includes(9),
  },
  {
    id: "beat5_water_returns",
    title: "Water, Partly",
    lines: [
      "The well coughed up water this morning.",
      "An hour of it, anyway. The town is watching.",
      "Mae: An hour of water is an hour more than yesterday. I'll take it.",
    ],
    when: (f) => f.prosperity >= 40,
  },
  {
    id: "beat6_water_tower",
    title: "The Water Tower",
    lines: [
      "The water crew's last wish is done.",
      "Water is stored for the night now. The town can stay awake.",
      "Mae: The tower's ours. Keep it full and the town stays awake.",
    ],
    when: (f) => f.waterWishDone,
  },
  {
    id: "beat7_mine_secret",
    title: "The Mine's Secret",
    lines: [
      "The mine doesn't just dig ore. It feeds the spring's pipe.",
      "Lars means to shut it off. He says a dead town doesn't need water.",
      "Mae: Then we shut his valve before he shuts ours.",
    ],
    when: (f) => f.milestonesClaimed.includes(11),
  },
  {
    id: "beat8_final_dive",
    title: "The Final Dive",
    lines: [
<<<<<<< HEAD
      "Lars is down at the bottom of the mine. He never thought the town would come back.",
      "The spring runs day and night now. Lanterns are lit on every porch.",
      "Mae: We did that. Let's go home.",
=======
      "Lars is waiting at the bottom of the mine.",
      "He thinks Dustwell is already dead. Go and show him it isn't.",
      "Mae: Let's go end this, partner.",
>>>>>>> origin/dev
    ],
    when: (f) => f.milestonesClaimed.includes(12),
  },
];

/** The first beat not yet seen whose state is met, or null. */
export function nextStoryBeatScene(
  seen: readonly string[],
  facts: BeatFacts,
): StoryBeatScene | null {
  return (
    STORY_BEAT_SCENES.find(
      (b) => b.lines.length > 0 && !seen.includes(b.id) && b.when(facts),
    ) ?? null
  );
}
