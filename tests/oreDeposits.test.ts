import { describe, expect, it } from "vitest";
import { generateDungeon } from "../src/game/systems/DungeonGenerator";
import { placeOreDeposits } from "../src/game/data/oreDeposits";

describe("ore deposits", () => {
  it("is deterministic, on floor tiles, and clear of start/exit/chests", () => {
    for (let floor = 1; floor <= 8; floor++) {
      const map = generateDungeon(1234, floor);
      const a = placeOreDeposits(map, 1234, floor);
      expect(placeOreDeposits(map, 1234, floor)).toEqual(a);
      expect(a.length).toBeLessThanOrEqual(3);
      for (const d of a) {
        expect(map.tiles[d.y]![d.x]).toBe(1);
        expect(d).not.toEqual(map.exit);
        expect(d).not.toEqual(map.start);
        expect(map.chests.some((c) => c.x === d.x && c.y === d.y)).toBe(false);
      }
    }
  });
});
