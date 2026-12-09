import { describe, expect, it } from "vitest";
import {
  clampRevolverTier,
  pickRevolverTarget,
  revolverStats,
} from "../src/game/data/revolver";

describe("revolver", () => {
  it("clamps tier and reads stats", () => {
    expect(clampRevolverTier(undefined)).toBe(1);
    expect(clampRevolverTier(9)).toBe(4);
    expect(revolverStats(3).cylinder).toBe(8);
    expect(revolverStats(4).damage).toBeGreaterThan(revolverStats(3).damage);
    expect(revolverStats(1).damage).toBeLessThan(10);
  });

  it("picks the nearest target, preferring the facing side", () => {
    const targets = [
      { x: 100, y: 0 },
      { x: -90, y: 0 },
    ];
    expect(pickRevolverTarget(0, 0, 1, 0, targets)).toBe(0);
    expect(pickRevolverTarget(0, 0, -1, 0, targets)).toBe(1);
    expect(pickRevolverTarget(0, 0, 1, 0, [{ x: 500, y: 0 }])).toBe(-1);
  });
});
