import { describe, expect, it } from "vitest";
import { getMilestone, isMilestoneFloor } from "../src/game/data/dungeonDepth";
import { nextStoryBeatScene, type BeatFacts } from "../src/game/data/storyBeatScenes";

const base: BeatFacts = {
  prosperity: 0,
  milestonesClaimed: [],
  waterWishDone: false,
  forageTrips: 0,
};

describe("final dive", () => {
  it("floor 12 is a milestone with Lars Larsen as its boss", () => {
    expect(isMilestoneFloor(12)).toBe(true);
    expect(getMilestone(12)?.boss.name).toBe("Lars Larsen");
  });

  it("beat 8 plays once Lars is beaten, not before", () => {
    const earlier = [
      "beat2_first_fire",
      "beat3_rider_trail",
      "beat4_canyon_boss",
      "beat5_water_returns",
      "beat6_water_tower",
      "beat7_mine_secret",
    ];
    expect(nextStoryBeatScene(earlier, { ...base, milestonesClaimed: [11] })).toBeNull();
    expect(
      nextStoryBeatScene(earlier, { ...base, milestonesClaimed: [11, 12] })?.id,
    ).toBe("beat8_final_dive");
  });
});
