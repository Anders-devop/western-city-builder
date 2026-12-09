import { describe, it, expect } from "vitest";
import { nextStoryBeatScene } from "../src/game/data/storyBeatScenes";

const none = { prosperity: 0, milestonesClaimed: [], waterWishDone: false, forageTrips: 0 };

describe("story beat cutscenes", () => {
  it("plays nothing before any state is met", () => {
    expect(nextStoryBeatScene([], none)).toBeNull();
  });

  it("plays the first due beat once, then the next", () => {
    const f = { ...none, prosperity: 40 };
    expect(nextStoryBeatScene([], f)?.id).toBe("beat2_first_fire");
    expect(nextStoryBeatScene(["beat2_first_fire"], f)?.id).toBe(
      "beat5_water_returns",
    );
  });

  it("plays the rider's trail after the third forage trip", () => {
    const f = { ...none, forageTrips: 2 };
    expect(nextStoryBeatScene([], f)).toBeNull();
    expect(nextStoryBeatScene([], { ...f, forageTrips: 3 })?.id).toBe(
      "beat3_rider_trail",
    );
  });

  it("keeps beat 8 silent until its state exists", () => {
    const f = { prosperity: 100, milestonesClaimed: [3, 5, 7, 9, 11], waterWishDone: true, forageTrips: 3 };
    const ids = [];
    let seen: string[] = [];
    for (let i = 0; i < 10; i++) {
      const b = nextStoryBeatScene(seen, f);
      if (!b) break;
      ids.push(b.id);
      seen = [...seen, b.id];
    }
    expect(ids).not.toContain("beat8_final_dive");
    expect(ids).toEqual([
      "beat2_first_fire",
      "beat3_rider_trail",
      "beat4_canyon_boss",
      "beat5_water_returns",
      "beat6_water_tower",
      "beat7_mine_secret",
    ]);
  });
});
