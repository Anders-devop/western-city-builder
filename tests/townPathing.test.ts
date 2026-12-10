import { describe, expect, it } from "vitest";
import { mapH, mapW } from "../src/game/data/townGrid";
import {
  buildTownWalkGrid,
  findTownPath,
  type TownPathingPlacement,
} from "../src/game/systems/townPathing";

const grid = (placements: TownPathingPlacement[] = [], roads: { gx: number; gy: number }[] = []) =>
  buildTownWalkGrid(placements, roads, { blockReserved: false });

describe("townPathing", () => {
  it("blocks the map border", () => {
    const { blocked } = grid();
    expect(blocked[0]![0]).toBe(true);
    expect(blocked[mapH() - 1]![mapW() - 1]).toBe(true);
    expect(blocked[5]![5]).toBe(false);
  });

  it("blocks building footprints but not campfires", () => {
    const { blocked } = grid([
      { id: 1, buildingId: "saloon", gx: 4, gy: 4, w: 2, h: 2 },
      { id: 2, buildingId: "campfire", gx: 8, gy: 7, w: 1, h: 1 },
    ]);
    expect(blocked[4]![4]).toBe(true);
    expect(blocked[5]![5]).toBe(true);
    expect(blocked[7]![8]).toBe(false);
  });

  it("allowPlacementId makes the target site walkable", () => {
    const { blocked } = buildTownWalkGrid(
      [{ id: 1, buildingId: "saloon", gx: 4, gy: 4, w: 2, h: 2 }],
      [],
      { allowPlacementId: 1, blockReserved: false },
    );
    expect(blocked[4]![4]).toBe(false);
  });

  it("finds a path between open tiles, inclusive of both ends", () => {
    const { blocked, road, hasAnyRoad } = grid();
    const path = findTownPath(blocked, road, hasAnyRoad, { gx: 2, gy: 2 }, { gx: 6, gy: 2 });
    expect(path).not.toBeNull();
    expect(path![0]).toEqual({ gx: 2, gy: 2 });
    expect(path![path!.length - 1]).toEqual({ gx: 6, gy: 2 });
    expect(path!.length).toBe(5);
  });

  it("returns single-tile path when start equals goal", () => {
    const { blocked, road, hasAnyRoad } = grid();
    expect(findTownPath(blocked, road, hasAnyRoad, { gx: 3, gy: 3 }, { gx: 3, gy: 3 })).toEqual([{ gx: 3, gy: 3 }]);
  });

  it("returns null for blocked endpoints and walled-off goals", () => {
    const { blocked, road, hasAnyRoad } = grid();
    expect(findTownPath(blocked, road, hasAnyRoad, { gx: 0, gy: 0 }, { gx: 3, gy: 3 })).toBeNull();
    const wall: TownPathingPlacement[] = [];
    for (let gy = 1; gy < mapH() - 1; gy++) wall.push({ id: gy, buildingId: "wall", gx: 5, gy, w: 1, h: 1 });
    const g = grid(wall);
    expect(findTownPath(g.blocked, g.road, g.hasAnyRoad, { gx: 2, gy: 2 }, { gx: 8, gy: 2 })).toBeNull();
  });

  it("prefers roads over a shorter dirt route", () => {
    // Road detours along row 2 -> 8 via row 3; dirt direct is row 2 but costs more.
    const roads = [];
    for (let gx = 2; gx <= 7; gx++) roads.push({ gx, gy: 3 });
    roads.push({ gx: 2, gy: 2 }, { gx: 7, gy: 2 });
    const g = grid([], roads);
    const path = findTownPath(g.blocked, g.road, g.hasAnyRoad, { gx: 2, gy: 2 }, { gx: 7, gy: 2 })!;
    expect(path.some((t) => t.gy === 3)).toBe(true);
  });
});
