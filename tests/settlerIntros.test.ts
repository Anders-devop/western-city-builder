import { describe, expect, it } from "vitest";
import { queueSettlerIntro, settlerIntroLines, takeSettlerIntro } from "../src/game/data/settlerIntros";

describe("settler intros", () => {
  it("every known settler gets two short first-time lines", () => {
    for (const id of ["lure_rust", "lure_cal", "lure_smith", "lure_trader", "lure_scout", "lure_barkeeper"]) {
      const lines = settlerIntroLines(id, "X");
      expect(lines.length).toBe(2);
      expect(lines.every((l) => l.length > 0 && l.length < 90)).toBe(true);
    }
  });
  it("unknown settlers fall back to a line with their name", () => {
    expect(settlerIntroLines("lure_new", "Mo")[0]).toContain("Mo");
  });
  it("a queued intro is taken once", () => {
    queueSettlerIntro("lure_cal");
    expect(takeSettlerIntro("Cal")).not.toBeNull();
    expect(takeSettlerIntro("Cal")).toBeNull();
  });
});
