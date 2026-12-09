import { describe, expect, it } from "vitest";
import { residentTownHint } from "../src/game/systems/prosperity";

describe("residentTownHint", () => {
  it("gives a different line per tier for each resident", () => {
    const lines = [0, 25, 45, 65, 90].map((s) => residentTownHint("cal", s));
    expect(new Set(lines).size).toBe(5);
    const rust = [0, 25, 45, 65, 90].map((s) => residentTownHint("rust", s));
    expect(new Set(rust).size).toBe(5);
  });

  it("never prints a digit or a tier name", () => {
    for (const r of ["cal", "rust", "barkeeper", "smith", "trader"] as const) {
      for (const s of [0, 25, 45, 65, 90]) {
        const line = residentTownHint(r, s);
        expect(line).not.toMatch(/\d/);
        expect(line).not.toMatch(/\b(Dust|Stirring|Settled|Bustling|Flourishing)\b/);
      }
    }
  });
});
