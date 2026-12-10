import { streamX } from "../src/game/data/townGrid";
import { describe, expect, it } from "vitest";
import {
  LAND_STEPS,
  MAX_MAP_H,
  MAX_MAP_W,
  isBorder,
  mapH,
  mapW,
  setLandTierSource,
} from "../src/game/data/townGrid";

describe("land steps", () => {
  it("starts at the 13x13 map", () => {
    setLandTierSource(() => 0);
    expect(mapW()).toBe(13);
    expect(mapH()).toBe(13);
    expect(isBorder(12, 5)).toBe(true);
  });

  it("opens east then south and moves the edge", () => {
    setLandTierSource(() => 1);
    expect(mapW()).toBe(16);
    expect(mapH()).toBe(13);
    expect(isBorder(14, 8)).toBe(false);
    expect(isBorder(15, 8)).toBe(true);
    setLandTierSource(() => 2);
    expect(mapH()).toBe(16);
    expect(isBorder(5, 14)).toBe(false);
    expect(isBorder(5, 15)).toBe(true);
  });

  it("keeps the creek blocked after the edge moves past it", () => {
    setLandTierSource(() => 4);
    expect(isBorder(streamX(2), 2)).toBe(true);
    expect(isBorder(streamX(5), 5)).toBe(true);
    expect(isBorder(10, 5)).toBe(false);
  });

  it("grows by three tiles per step up to 25x25", () => {
    for (let i = 1; i < LAND_STEPS.length; i++) {
      const prev = LAND_STEPS[i - 1]!;
      const next = LAND_STEPS[i]!;
      expect(next.w + next.h - prev.w - prev.h).toBe(3);
    }
    const last = LAND_STEPS[LAND_STEPS.length - 1]!;
    expect(last.w).toBe(25);
    expect(last.h).toBe(25);
    expect(MAX_MAP_W).toBe(25);
    expect(MAX_MAP_H).toBe(25);
  });

  it("never exceeds the last step", () => {
    setLandTierSource(() => 99);
    expect(mapW()).toBe(LAND_STEPS[LAND_STEPS.length - 1]!.w);
    setLandTierSource(() => 0);
  });
});
