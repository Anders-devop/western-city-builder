import { afterEach, beforeEach, describe, expect, it } from "vitest";
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

import { GameState } from "../src/game/GameState";
import { STASH_T2 } from "../src/game/data/upgradeRecipes";
import { interiorRoomSize } from "../src/game/data/interiors";
import { setTownPeriodOverride } from "../src/game/systems/townTime";

function seedStash(gx = 3, gy = 3): void {
  GameState.data.placements = [
    { id: 1, buildingId: "stash", gx, gy, rotation: 0 },
  ];
  GameState.data.nextPlacementId = 2;
  GameState.data.roads = [];
  GameState.data.lure.jobs = [];
  GameState.data.inventory = { wood: 20, ore: 0, hide: 4, herbs: 0, relics: 0, scrap: 6 };
  GameState.data.storage = { wood: 0, ore: 0, hide: 0, herbs: 0, relics: 0, scrap: 0 };
}

describe("stash storage", () => {
  beforeEach(() => {
    setTownPeriodOverride("day");
    seedStash();
  });
  afterEach(() => setTownPeriodOverride(null));

  it("stores and takes materials, capped by capacity", () => {
    expect(GameState.stashCapacity()).toBe(30);
    expect(GameState.storeMaterial("wood", 20)).toBeNull();
    expect(GameState.data.storage.wood).toBe(20);
    expect(GameState.data.inventory.wood).toBe(0);
    expect(GameState.takeMaterial("wood", 5)).toBeNull();
    expect(GameState.data.storage.wood).toBe(15);
    expect(GameState.data.inventory.wood).toBe(5);
  });

  it("settlers draw build mats from the pack first, then the stash", () => {
    GameState.storeMaterial("wood", 15);
    expect(GameState.buildMats().wood).toBe(20);
    GameState.payBuildCost({ wood: 8 });
    expect(GameState.data.inventory.wood).toBe(0);
    expect(GameState.data.storage.wood).toBe(12);
  });

  it("a Stash is not enterable; the Barn is", () => {
    const p = GameState.data.placements[0]!;
    expect(GameState.isEnterableNow(p)).toBe(false);
    p.tier = 2;
    expect(GameState.isEnterableNow(p)).toBe(true);
    expect(GameState.footprintFor("stash")).toEqual({ w: 2, h: 2 });
    expect(GameState.stashCapacity()).toBe(80);
    expect(interiorRoomSize("stash", "front")).toEqual({ w: 9, h: 9 });
  });
});

describe("barn upgrade fit", () => {
  beforeEach(() => {
    setTownPeriodOverride("day");
    seedStash();
  });
  afterEach(() => setTownPeriodOverride(null));

  it("starts when there is room and reserves the 2x2 footprint", () => {
    GameState.data.inventory.wood = 20;
    expect(GameState.beginUpgradeConstruction(STASH_T2, noonMs())).toBeNull();
    expect(GameState.footprintFor("stash")).toEqual({ w: 2, h: 2 });
    expect(GameState.canPlace("campfire", 4, 4)).not.toBeNull();
  });

  it("refuses and points to the Build menu when a neighbour is in the way", () => {
    GameState.data.placements.push({ id: 2, buildingId: "well", gx: 4, gy: 3, rotation: 0 });
    const msg = GameState.beginUpgradeConstruction(STASH_T2, noonMs());
    expect(msg).toContain("Build menu");
    expect(GameState.data.lure.jobs).toHaveLength(0);
    expect(GameState.footprintFor("stash")).toEqual({ w: 1, h: 1 });
  });
});

function noonMs(): number {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d.getTime();
}
