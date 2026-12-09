import { describe, expect, it } from "vitest";
import { familyPlace, familyTilesAround } from "../src/game/systems/families";
import { FAMILIES, familyForResident } from "../src/game/data/families";

describe("familyPlace", () => {
  it("hidden until the cabin is placed", () => {
    expect(familyPlace({ home: "none", period: "day", constructing: false, caravanBeat: null })).toBe("hidden");
  });
  it("outside by day once the cabin is finished, indoors otherwise", () => {
    expect(familyPlace({ home: "complete", period: "day", constructing: false, caravanBeat: null })).toBe("yard");
    expect(familyPlace({ home: "complete", period: "evening", constructing: false, caravanBeat: null })).toBe("hidden");
    expect(familyPlace({ home: "complete", period: "night", constructing: false, caravanBeat: null })).toBe("hidden");
  });
  it("helps and plays on site while building", () => {
    expect(familyPlace({ home: "building", period: "day", constructing: true, caravanBeat: "park_site" })).toBe("site");
    expect(familyPlace({ home: "building", period: "day", constructing: true, caravanBeat: "done" })).toBe("site");
  });
  it("stays hidden while the caravan rides in, even if the cabin is placed", () => {
    expect(familyPlace({ home: "building", period: "day", constructing: false, caravanBeat: "enter" })).toBe("hidden");
    expect(familyPlace({ home: "building", period: "day", constructing: false, caravanBeat: null })).toBe("hidden");
  });
  it("stays inside the wagon while the caravan rolls in", () => {
    expect(familyPlace({ home: "building", period: "day", constructing: true, caravanBeat: "enter" })).toBe("hidden");
  });
  it("sleeps at night during construction", () => {
    expect(familyPlace({ home: "building", period: "night", constructing: true, caravanBeat: "hold_night" })).toBe("hidden");
  });
});

describe("familyTilesAround", () => {
  it("returns only tiles outside the footprint within radius", () => {
    const tiles = familyTilesAround(5, 5, 2, 2, 1, () => true);
    expect(tiles.length).toBe(4 * 4 - 4);
    expect(tiles.some((t) => t.gx === 5 && t.gy === 5)).toBe(false);
    expect(tiles.every((t) => t.gx >= 4 && t.gx <= 7 && t.gy >= 4 && t.gy <= 7)).toBe(true);
  });
  it("skips unwalkable tiles", () => {
    const tiles = familyTilesAround(5, 5, 1, 1, 1, (x) => x !== 4);
    expect(tiles.some((t) => t.gx === 4)).toBe(false);
  });
});

describe("family data", () => {
  it("each family maps to a Regular and has kids and lines", () => {
    for (const f of FAMILIES) {
      expect(familyForResident(f.residentRecipeId)).toBe(f);
      expect(f.kids.length).toBeGreaterThan(0);
      for (const m of [f.spouse, ...f.kids]) expect(m.lines.length).toBeGreaterThan(0);
    }
  });
});
