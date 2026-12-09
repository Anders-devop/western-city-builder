import { describe, expect, it } from "vitest";
import { rollChestDiscovery } from "../src/game/data/discoveryScraps";

describe("discovery scraps", () => {
  it("never drops on floor 1", () => {
    expect(rollChestDiscovery(1, [], () => 0)).toBeNull();
  });

  it("drops the next unfound scrap on a low roll", () => {
    expect(rollChestDiscovery(2, [], () => 0.01)).toBe("smith_notes");
    expect(rollChestDiscovery(2, ["smith_notes"], () => 0.01)).toBe("barrel_sketch");
  });

  it("stops once everything is found, and misses on a high roll", () => {
    expect(rollChestDiscovery(5, ["smith_notes", "barrel_sketch"], () => 0)).toBeNull();
    expect(rollChestDiscovery(2, [], () => 0.9)).toBeNull();
  });

  it("chance is capped", () => {
    expect(rollChestDiscovery(99, [], () => 0.29)).toBe("smith_notes");
    expect(rollChestDiscovery(99, [], () => 0.31)).toBeNull();
  });
});

import { MILESTONE_FLOORS, MILESTONES } from "../src/game/data/dungeonDepth";
import { BLUEPRINT_SCRAP_LIST } from "../src/game/data/blueprintScraps";

describe("depth milestones", () => {
  it("every milestone floor has a boss; plan scraps sit on the plan floors", () => {
    expect(MILESTONE_FLOORS).toContain(11);
    for (const f of MILESTONE_FLOORS) {
      expect(MILESTONES[f].boss.hp).toBeGreaterThan(0);
    }
    // Floor 10 (the mine's second floor) is a boss floor without a plan scrap.
    expect(BLUEPRINT_SCRAP_LIST.find((s) => s.floor === 10)).toBeUndefined();
    expect(BLUEPRINT_SCRAP_LIST.find((s) => s.floor === 9)).toBeTruthy();
  });
});
