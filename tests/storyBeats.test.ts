import { describe, expect, it } from "vitest";
import { storyLineForThreshold, STORY_BEAT_LINES } from "../src/game/data/storyBeats";

describe("story beats", () => {
  it("gives the first-fire beat at Stirring and the water beat at Settled", () => {
    expect(storyLineForThreshold(20)).toBe(STORY_BEAT_LINES[20]);
    expect(storyLineForThreshold(40)).toBe(STORY_BEAT_LINES[40]);
  });

  it("has no beat yet for the higher thresholds", () => {
    expect(storyLineForThreshold(60)).toBeNull();
    expect(storyLineForThreshold(80)).toBeNull();
  });

  it("keeps beat lines short and free of digits", () => {
    for (const line of Object.values(STORY_BEAT_LINES)) {
      expect(line).not.toMatch(/\d/);
      expect(line.length).toBeLessThan(90);
    }
  });
});
