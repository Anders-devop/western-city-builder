import { describe, expect, it } from "vitest";
import { storyJournal } from "../src/game/data/storyJournal";

describe("storyJournal", () => {
  it("starts with no beats played and the first milestone as the goal", () => {
    const j = storyJournal([], []);
    expect(j.soFar).toEqual([]);
    expect(j.goal).toMatch(/^Goal: /);
  });

  it("lists played beats by title, in story order", () => {
    const j = storyJournal(["beat3_rider_trail", "beat2_first_fire"], []);
    expect(j.soFar).toEqual(["First Fire", "The Rider's Trail"]);
  });

  it("changes its signature when a beat or milestone is added", () => {
    const a = storyJournal(["beat2_first_fire"], [3]);
    const b = storyJournal(["beat2_first_fire", "beat3_rider_trail"], [3]);
    const c = storyJournal(["beat2_first_fire"], [3, 5]);
    expect(b.signature).not.toBe(a.signature);
    expect(c.signature).not.toBe(a.signature);
  });

  it("says so once every milestone is claimed", () => {
    const j = storyJournal([], [3, 5, 7, 9, 10, 11, 12]);
    expect(j.goal).toContain("all blueprints found");
  });
});
