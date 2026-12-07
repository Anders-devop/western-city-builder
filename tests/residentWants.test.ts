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
