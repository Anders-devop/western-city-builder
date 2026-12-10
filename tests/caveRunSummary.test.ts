import { describe, it, expect } from "vitest";
import { caveRunSummaryLines } from "../src/game/data/caveRunSummary";

describe("Cave trip summary", () => {
  it("says nothing for a quick trip with nothing found", () => {
    expect(caveRunSummaryLines({ gained: {}, deepestFloor: 1, collapsed: false })).toEqual([]);
  });

  it("lists what came back and the deepest floor", () => {
    const lines = caveRunSummaryLines({
      gained: { wood: 3, ore: 2 },
      deepestFloor: 4,
      collapsed: false,
    });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("floor 4");
    expect(lines[1]).toContain("+3");
    expect(lines[1]).toContain("+2");
  });

  it("explains a collapse even with no loot", () => {
    const lines = caveRunSummaryLines({ gained: {}, deepestFloor: 2, collapsed: true });
    expect(lines[0]).toContain("woke up at camp");
    expect(lines[1]).toBe("Nothing hauled back this time.");
  });
});
