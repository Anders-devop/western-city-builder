import { describe, expect, it } from "vitest";
import {
  footprintChebyshev,
  isCalWellLayoutMet,
  isRustFireLayoutMet,
  normalizeResidentWants,
} from "../src/game/systems/residentWants";
import type { PlacedBuilding } from "../src/game/GameState";

const p = (id: number, buildingId: PlacedBuilding["buildingId"], gx: number, gy: number, extra = {}): PlacedBuilding => ({
  id, buildingId, gx, gy, rotation: 0, ...extra,
});

describe("normalizeResidentWants", () => {
  it("returns empty for non-objects", () => {
    expect(normalizeResidentWants(undefined)).toEqual({});
    expect(normalizeResidentWants("x")).toEqual({});
  });

  it("drops entries with invalid status and keeps valid ones", () => {
    const out = normalizeResidentWants({
      rust: { status: "satisfied", rewarded: true },
      cal: { status: "bogus" },
    });
    expect(out.cal).toBeUndefined();
    expect(out.rust).toEqual({ wantId: "want_rust_fire_nearby", status: "satisfied", rewarded: true });
  });

  it("keeps finite buildingEndsAt only", () => {
    const ok = normalizeResidentWants({ barkeeper: { status: "building", buildingEndsAt: 123 } });
    expect(ok.barkeeper?.buildingEndsAt).toBe(123);
    const bad = normalizeResidentWants({ barkeeper: { status: "building", buildingEndsAt: NaN } });
    expect(bad.barkeeper?.buildingEndsAt).toBeUndefined();
  });
});

describe("layout wants", () => {
  it("Rust want needs a finished cabin and a finished campfire nearby", () => {
    const near = [p(1, "rusts_cabin", 3, 3), p(2, "campfire", 5, 3)];
    expect(footprintChebyshev(near[0]!, near[1]!)).toBeLessThanOrEqual(2);
    expect(isRustFireLayoutMet(near)).toBe(true);
  });

  it("Rust want fails when far, missing, or unfinished", () => {
    expect(isRustFireLayoutMet([p(1, "rusts_cabin", 1, 1), p(2, "campfire", 9, 9)])).toBe(false);
    expect(isRustFireLayoutMet([p(1, "rusts_cabin", 3, 3)])).toBe(false);
    expect(isRustFireLayoutMet([p(1, "rusts_cabin", 3, 3, { phase: "site" }), p(2, "campfire", 5, 3)])).toBe(false);
  });

  it("Cal want needs a well near the cabin", () => {
    expect(isCalWellLayoutMet([p(1, "cals_cabin", 3, 3)])).toBe(false);
    expect(isCalWellLayoutMet([p(1, "cals_cabin", 1, 1), p(2, "well", 9, 9)])).toBe(false);
  });
});

import {
  isWantMet,
  wantAnchorReady,
  wantShortage,
  wantZoneTilesFor,
} from "../src/game/systems/residentWants";
import {
  CAL_ROAD_WANT_ID,
  RUST_GATE_WANT_ID,
  RUST_SHADE_WANT_ID,
  WANTS,
  wantById,
} from "../src/game/data/wants";

describe("data-driven wants (D10)", () => {
  const road = (gx: number, gy: number) => ({ gx, gy });

  it("table has unique ids and legacy slots for the original three", () => {
    expect(new Set(WANTS.map((w) => w.id)).size).toBe(WANTS.length);
    expect(WANTS.filter((w) => w.saveKey).map((w) => w.saveKey)).toEqual([
      "barkeeper",
      "rust",
      "cal",
    ]);
  });

  it("road_adjacent: needs a road touching the finished cabin", () => {
    const def = wantById(CAL_ROAD_WANT_ID)!;
    const cabin = p(1, "cals_cabin", 10, 10);
    expect(wantAnchorReady(def, { placements: [], roads: [] })).toBe(false);
    expect(isWantMet(def, { placements: [cabin], roads: [] })).toBe(false);
    expect(isWantMet(def, { placements: [cabin], roads: [road(30, 30)] })).toBe(false);
    expect(wantShortage(def, { placements: [cabin], roads: [] })).toMatch(/road/i);
    // touching the footprint edge (left of x=10)
    expect(isWantMet(def, { placements: [cabin], roads: [road(9, 10)] })).toBe(true);
  });

  it("road_adjacent ignores an unfinished cabin", () => {
    const def = wantById(CAL_ROAD_WANT_ID)!;
    const site = p(1, "cals_cabin", 10, 10, { phase: "site" });
    expect(isWantMet(def, { placements: [site], roads: [road(9, 10)] })).toBe(false);
  });

  it("near_cave_gate: a finished well within 3 tiles of the Cave gate (5,9)", () => {
    const def = wantById(RUST_GATE_WANT_ID)!;
    expect(isWantMet(def, { placements: [p(1, "well", 5, 6)], roads: [] })).toBe(true);
    expect(isWantMet(def, { placements: [p(1, "well", 12, 2)], roads: [] })).toBe(false);
    expect(wantShortage(def, { placements: [], roads: [] })).toMatch(/no/i);
    const zone = wantZoneTilesFor(def, { placements: [], roads: [] });
    expect(zone.length).toBe(24); // ring of radius 3 = 7*7 - 5*5
  });

  it("normalizeResidentWants keeps known extra wants and drops unknown ones", () => {
    const out = normalizeResidentWants({
      extra: {
        [CAL_ROAD_WANT_ID]: { status: "satisfied", rewarded: true },
        want_removed: { status: "active" },
        [RUST_GATE_WANT_ID]: { status: "bogus" },
      },
    });
    expect(out.extra).toEqual({
      [CAL_ROAD_WANT_ID]: { status: "satisfied", rewarded: true },
    });
  });
});

describe("scenery_near want", () => {
  const def = wantById(RUST_SHADE_WANT_ID)!;
  const cabin = p(1, "rusts_cabin", 10, 10);
  const tree = (gx: number, gy: number) => ({ gx, gy, id: "scenery_tree" });

  it("needs a tree within 2 tiles of the finished cabin", () => {
    expect(isWantMet(def, { placements: [cabin], roads: [] })).toBe(false);
    expect(wantShortage(def, { placements: [cabin], roads: [] })).toMatch(/tree/i);
    expect(isWantMet(def, { placements: [cabin], roads: [], scenery: [tree(30, 30)] })).toBe(false);
    expect(isWantMet(def, { placements: [cabin], roads: [], scenery: [tree(8, 10)] })).toBe(true);
  });

  it("ignores other scenery and unfinished cabins", () => {
    expect(isWantMet(def, { placements: [cabin], roads: [], scenery: [{ gx: 9, gy: 10, id: "scenery_pond" }] })).toBe(false);
    const site = p(1, "rusts_cabin", 10, 10, { phase: "site" });
    expect(isWantMet(def, { placements: [site], roads: [], scenery: [tree(9, 10)] })).toBe(false);
  });

  it("scenery never satisfies a road_adjacent want", () => {
    const roadDef = wantById(CAL_ROAD_WANT_ID)!;
    const cal = p(2, "cals_cabin", 10, 10);
    expect(isWantMet(roadDef, { placements: [cal], roads: [], scenery: [tree(9, 10)] })).toBe(false);
  });
});
