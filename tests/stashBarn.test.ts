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
    expect(GameState.stashCapacity()).toBe(50);
    expect(GameState.storeMaterial("wood", 20)).toBeNull();
    expect(GameState.stashSlots()[0]!.storage.wood).toBe(20);
    expect(GameState.data.inventory.wood).toBe(0);
    expect(GameState.takeMaterial("wood", 5)).toBeNull();
    expect(GameState.stashSlots()[0]!.storage.wood).toBe(15);
    expect(GameState.data.inventory.wood).toBe(5);
  });

  it("settlers draw build mats from the pack first, then the stash", () => {
    GameState.storeMaterial("wood", 15);
    expect(GameState.buildMats().wood).toBe(20);
    GameState.payBuildCost({ wood: 8 });
    expect(GameState.data.inventory.wood).toBe(0);
    expect(GameState.stashSlots()[0]!.storage.wood).toBe(12);
  });

  it("a Stash is not enterable; the Barn is", () => {
    const p = GameState.data.placements[0]!;
    expect(GameState.isEnterableNow(p)).toBe(false);
    p.tier = 2;
    expect(GameState.isEnterableNow(p)).toBe(true);
    expect(GameState.footprintFor("stash")).toEqual({ w: 2, h: 2 });
    expect(GameState.stashCapacity()).toBe(150); // Barn: three 50-unit stashes at least
    expect(interiorRoomSize("stash", "front")).toEqual({ w: 9, h: 9 });
  });
});

describe("several stashes", () => {
  beforeEach(() => {
    setTownPeriodOverride("day");
    seedStash();
  });
  afterEach(() => setTownPeriodOverride(null));

  it("can build more than one, each with its own contents and name", () => {
    GameState.data.placements.push({ id: 2, buildingId: "stash", gx: 6, gy: 6, rotation: 0 });
    GameState.data.inventory.wood = 30;
    expect(GameState.stashCapacity()).toBe(100);
    const [a, b] = GameState.stashSlots();
    GameState.storeMaterial("wood", 10, a!.key);
    GameState.storeMaterial("wood", 5, b!.key);
    expect(GameState.stashSlot(a!.key)!.stored).toBe(10);
    expect(GameState.stashSlot(b!.key)!.stored).toBe(5);
    expect(GameState.renameStashSlot(b!.key, "  Ore   shed!  ")).toBe("Ore   shed!");
    expect(GameState.stashSlot(b!.key)!.name).toBe("Ore   shed!");
    expect(GameState.stashSlot(a!.key)!.name).toBe("Stash 1");
  });

  it("build costs draw from every stash", () => {
    GameState.data.placements.push({ id: 2, buildingId: "stash", gx: 6, gy: 6, rotation: 0 });
    GameState.data.inventory.wood = 0;
    GameState.stashSlots().forEach((x) => (x.storage.wood = 7));
    expect(GameState.buildMats().wood).toBe(14);
    GameState.payBuildCost({ wood: 10 });
    expect(GameState.buildMats().wood).toBe(4);
  });

  it("an old shared pool moves into the first stash", () => {
    GameState.data.storage = { wood: 9, ore: 0, hide: 0, herbs: 0, relics: 0, scrap: 0 };
    expect(GameState.stashSlots()[0]!.storage.wood).toBe(9);
    expect(GameState.data.storage.wood).toBe(0);
  });

  it("the Barn keeps at least 3 bins and keeps existing stashes", () => {
    GameState.data.placements[0]!.tier = 2;
    expect(GameState.stashSlots()).toHaveLength(3);
    // five stashes: all five are present, no extra bins
    GameState.data.placements[0]!.bins = undefined;
    for (let i = 2; i <= 5; i++) {
      GameState.data.placements.push({ id: i, buildingId: "stash", gx: 6 + i, gy: 6, rotation: 0 });
    }
    expect(GameState.stashSlots()).toHaveLength(5);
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
