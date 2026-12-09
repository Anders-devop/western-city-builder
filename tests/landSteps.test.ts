import { streamX } from "../src/game/data/townGrid";
import { describe, expect, it } from "vitest";
import {
  LAND_STEPS,
  isBorder,
  mapH,
  mapW,
  setLandTierSource,
} from "../src/game/data/townGrid";

describe("land steps", () => {
  it("starts at the original 11x11 map", () => {
    setLandTierSource(() => 0);
    expect(mapW()).toBe(11);
    expect(mapH()).toBe(11);
    expect(isBorder(10, 5)).toBe(true);
  });

  it("opens east then south and moves the edge", () => {
    setLandTierSource(() => 1);
    expect(mapW()).toBe(14);
    expect(mapH()).toBe(11);
    expect(isBorder(11, 8)).toBe(false);
    expect(isBorder(13, 8)).toBe(true);
    setLandTierSource(() => 2);
    expect(mapH()).toBe(14);
    expect(isBorder(5, 11)).toBe(false);
  });

  it("keeps the creek blocked after the edge moves past it", () => {
    setLandTierSource(() => 4);
    expect(isBorder(streamX(2), 2)).toBe(true);
    expect(isBorder(streamX(5), 5)).toBe(true);
    expect(isBorder(10, 5)).toBe(false);
  });

  it("never exceeds the last step", () => {
    setLandTierSource(() => 99);
    expect(mapW()).toBe(LAND_STEPS[LAND_STEPS.length - 1]!.w);
    setLandTierSource(() => 0);
  });
});
