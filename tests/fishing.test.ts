import { describe, expect, it } from "vitest";
import {
  FISH_BITE_WINDOW_MS,
  FishingSession,
  rollCatch,
  rollWaitMs,
} from "../src/game/systems/fishing";

describe("fishing session", () => {
  it("bites after the wait and catches on a tap in the window", () => {
    const s = new FishingSession();
    s.cast(1000);
    expect(s.update(500)).toBe("none");
    expect(s.update(600)).toBe("bite");
    expect(s.press()).toBe("caught");
    expect(s.active).toBe(false);
  });

  it("misses when the bite window passes", () => {
    const s = new FishingSession();
    s.cast(100);
    expect(s.update(200)).toBe("bite");
    expect(s.update(FISH_BITE_WINDOW_MS + 1)).toBe("missed");
    expect(s.active).toBe(false);
  });

  it("a tap before the bite pulls the line", () => {
    const s = new FishingSession();
    s.cast(2000);
    expect(s.press()).toBe("tooEarly");
    expect(s.active).toBe(false);
    expect(s.press()).toBe("none");
  });
});

describe("catch table", () => {
  it("rolls food on a mid roll and relics on a low night roll", () => {
    expect(rollCatch("day", () => 0.9).kind).toBe("food");
    const relic = rollCatch("night", () => 0.1);
    expect(relic).toMatchObject({ kind: "mat", mat: "relics" });
    expect(rollCatch("day", () => 0.1)).toMatchObject({ kind: "mat", mat: "scrap" });
  });

  it("wait stays in range", () => {
    expect(rollWaitMs(() => 0)).toBeGreaterThanOrEqual(1400);
    expect(rollWaitMs(() => 1)).toBeLessThanOrEqual(3600);
  });
});
