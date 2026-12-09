import { describe, expect, it } from "vitest";
import {
  PROSPERITY,
  PROSPERITY_DWELLINGS,
  PROSPERITY_OPS,
  PROSPERITY_TIERS,
  clampScore,
  computeProsperity,
  normalizeProsperity,
  prosperityTier,
} from "../src/game/systems/prosperity";
import type { PlacedBuilding, PlacedRoad } from "../src/game/GameState";

const b = (id: number, buildingId: PlacedBuilding["buildingId"], extra = {}): PlacedBuilding => ({
  id, buildingId, gx: 2, gy: 2, rotation: 0, ...extra,
});
const road = (id: number): PlacedRoad => ({ id, roadId: "dirt" as PlacedRoad["roadId"], gx: id, gy: 1, rotation: 0 });
const empty = { placements: [], roads: [], settledSpecialists: [], residentWants: {} };

describe("prosperity", () => {
  it("empty town scores 0", () => {
    expect(computeProsperity(empty).score).toBe(0);
  });

  it("clamps scores to 0..100 and floors", () => {
    expect(clampScore(-5)).toBe(0);
    expect(clampScore(250)).toBe(100);
    expect(clampScore(12.9)).toBe(12);
  });

  it("counts completed ops landmarks but not sites under construction", () => {
    const op = PROSPERITY_OPS[0]!;
    expect(computeProsperity({ ...empty, placements: [b(1, op)] }).ops).toBe(PROSPERITY.opsLandmark);
    expect(computeProsperity({ ...empty, placements: [b(1, op, { phase: "site" })] }).ops).toBe(0);
  });

  it("counts completed dwellings", () => {
    const d = PROSPERITY_DWELLINGS[0]!;
    expect(computeProsperity({ ...empty, placements: [b(1, d)] }).dwellings).toBe(PROSPERITY.dwelling);
  });

  it("caps road points", () => {
    const roads = Array.from({ length: 40 }, (_, i) => road(i));
    expect(computeProsperity({ ...empty, roads }).roads).toBe(PROSPERITY.roadCap);
    expect(computeProsperity({ ...empty, roads: roads.slice(0, 3) }).roads).toBe(3 * PROSPERITY.roadPerTile);
  });

  it("scores satisfied wants only", () => {
    const r = computeProsperity({
      ...empty,
      residentWants: {
        rust: { wantId: "want_rust_fire_nearby", status: "satisfied" },
        cal: { wantId: "want_cal_well_nearby", status: "active" },
      },
    });
    expect(r.wants).toBe(PROSPERITY.satisfiedWant);
  });

  it("tiers cover every score with no gaps", () => {
    for (let s = 0; s <= 100; s++) {
      const t = prosperityTier(s);
      expect(s).toBeGreaterThanOrEqual(t.min);
      expect(s).toBeLessThanOrEqual(t.max);
    }
    expect(prosperityTier(0).id).toBe("dust");
    expect(prosperityTier(100).id).toBe(PROSPERITY_TIERS[PROSPERITY_TIERS.length - 1]!.id);
  });

  it("normalizeProsperity sanitizes junk", () => {
    expect(normalizeProsperity(null)).toEqual({ score: 0, toastedTiers: [] });
    const n = normalizeProsperity({ score: 999, toastedTiers: [20, 20, 33, "x", 40] });
    expect(n.score).toBe(100);
    expect(n.toastedTiers).toEqual([20, 40]);
  });
});

import { townRankLabel } from "../src/game/systems/prosperity";
describe("townRankLabel", () => {
  it("shows a rounded score and its tier name", () => {
    expect(townRankLabel(0)).toBe("Town 0 · Dust");
    expect(townRankLabel(44.6)).toBe("Town 44 · Settled");
    expect(townRankLabel(150)).toBe("Town 100 · Flourishing");
  });
});
