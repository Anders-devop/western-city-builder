import { describe, expect, it } from "vitest";
import {
  SCENERY_LIST,
  getPlaceable,
  isBlockingScenery,
  isRoadId,
} from "../src/game/data/buildings";
import { buildTownWalkGrid } from "../src/game/systems/townPathing";

describe("scenery", () => {
  it("is in the Build catalog with cheap recipes and is never a road", () => {
    expect(SCENERY_LIST.length).toBeGreaterThanOrEqual(5);
    for (const s of SCENERY_LIST) {
      expect(getPlaceable(s.id).kind).toBe("scenery");
      expect(isRoadId(s.id)).toBe(false);
      expect(Object.keys(s.recipe).length).toBeGreaterThan(0);
    }
  });

  it("trees and ponds block, flowers do not", () => {
    expect(isBlockingScenery("scenery_tree")).toBe(true);
    expect(isBlockingScenery("scenery_pond")).toBe(true);
    expect(isBlockingScenery("scenery_flowers")).toBe(false);
    expect(isBlockingScenery("road_straight")).toBe(false);
  });

  it("pathing grid blocks scenery tiles and does not treat them as road", () => {
    const grid = buildTownWalkGrid([], [
      { gx: 3, gy: 3, roadId: "scenery_tree" },
      { gx: 4, gy: 3, roadId: "scenery_flowers" },
    ]);
    expect(grid.blocked[3]![3]).toBe(true);
    expect(grid.blocked[3]![4]).toBe(false);
    expect(grid.road[3]![4]).toBe(false);
    expect(grid.hasAnyRoad).toBe(false);
  });
});
