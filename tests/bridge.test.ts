import { beforeEach, describe, expect, it } from "vitest";
import { GameState } from "../src/game/GameState";
import { isBorder, isStreamTile } from "../src/game/data/townGrid";

function firstStreamTile(gy: number): number {
  for (let x = 1; x < 10; x++) if (isStreamTile(x, gy)) return x;
  throw new Error("no stream tile");
}

describe("plank bridge", () => {
  beforeEach(() => {
    GameState.data.roads = [];
    GameState.data.landTier = 0;
  });

  it("only goes on water", () => {
    expect(GameState.canPlace("scenery_bridge", 2, 5)).toBe(
      "A bridge only goes over the water.",
    );
    expect(GameState.canPlace("scenery_bridge", firstStreamTile(5), 5)).toBeNull();
  });

  it("opens a water tile for walking once placed", () => {
    const x = firstStreamTile(5);
    expect(isBorder(x, 5)).toBe(true);
    GameState.data.roads.push({
      id: 900,
      roadId: "scenery_bridge",
      gx: x,
      gy: 5,
      rotation: 0,
    });
    expect(isBorder(x, 5)).toBe(false);
    expect(GameState.canPlace("scenery_bridge", x, 5)).toBe(
      "There's already a bridge there.",
    );
  });

  it("unlocks with Town Rank Settled", () => {
    expect(GameState.isSceneryLocked("scenery_bridge")).toBe(true);
    GameState.data.landTier = 2;
    expect(GameState.isSceneryLocked("scenery_bridge")).toBe(false);
  });
});
