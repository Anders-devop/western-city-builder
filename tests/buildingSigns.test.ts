import { describe, expect, it } from "vitest";
import { frontFaceAlpha } from "../src/game/data/doorFacing";

describe("front face visibility", () => {
  it("shows the south face, dims the sides, hides the back", () => {
    expect(frontFaceAlpha("south")).toBe(1);
    expect(frontFaceAlpha("east")).toBeGreaterThan(0);
    expect(frontFaceAlpha("east")).toBeLessThan(1);
    expect(frontFaceAlpha("west")).toBe(frontFaceAlpha("east"));
    expect(frontFaceAlpha("north")).toBe(0);
  });
});
