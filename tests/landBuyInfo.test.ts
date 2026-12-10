import { describe, expect, it } from "vitest";
import { GameState } from "../src/game/GameState";

describe("landBuyInfo", () => {
  it("is locked before Flourishing and visible", () => {
    const gs = GameState;
    gs.data.landTier = 0;
    const i = gs.landBuyInfo();
    expect(i.locked).toBe(true);
    expect(i.hidden).toBe(false);
    expect(i.cost).toEqual({ wood: 10, hide: 4 });
  });
  it("unlocks at tier 4 and hides at max", () => {
    const gs = GameState;
    gs.data.landTier = 4;
    expect(gs.landBuyInfo().locked).toBe(false);
    gs.data.landTier = 99;
    expect(gs.landBuyInfo().hidden).toBe(true);
  });
});
