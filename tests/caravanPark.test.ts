import { describe, expect, it } from "vitest";
import { behindParkTile, type TownPathingPlacement } from "../src/game/systems/townPathing";
import { mapH, mapW } from "../src/game/data/townGrid";

function grid(fill: boolean): boolean[][] {
  return Array.from({ length: mapH() }, () => Array.from({ length: mapW() }, () => fill));
}

const site: TownPathingPlacement = {
  id: 1, buildingId: "rusts_cabin", gx: 10, gy: 10, rotation: 0, phase: "complete", w: 2, h: 2,
} as TownPathingPlacement;

describe("behindParkTile never parks on a road", () => {
  it("returns null when every rear tile is road", () => {
    const blocked = grid(false);
    const road = grid(true);
    expect(behindParkTile(site, blocked, road)).toBeNull();
  });
  it("skips road tiles and picks a free roadless tile", () => {
    const blocked = grid(false);
    const road = grid(false);
    const first = behindParkTile(site, blocked, road);
    expect(first).not.toBeNull();
    road[first!.gy]![first!.gx] = true;
    const next = behindParkTile(site, blocked, road);
    expect(next).not.toBeNull();
    expect(next).not.toEqual(first);
    expect(road[next!.gy]![next!.gx]).toBe(false);
  });
});
