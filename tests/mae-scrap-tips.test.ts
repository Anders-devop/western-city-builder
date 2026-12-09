import { describe, it, expect } from "vitest";
import { GameState } from "../src/game/GameState";
import { BLUEPRINT_SCRAPS, BLUEPRINT_SCRAP_IDS } from "../src/game/data/blueprintScraps";

describe("Mae's find tips", () => {
  it("speaks in first person, never 'You found'", () => {
    for (const id of BLUEPRINT_SCRAP_IDS) {
      expect(BLUEPRINT_SCRAPS[id].maeTip).not.toMatch(/^You found/);
      expect(BLUEPRINT_SCRAPS[id].maeTip).not.toMatch(/Ask Mae/);
    }
  });

  it("stops the cylinder tip once tier 3 is reached", () => {
    GameState.data.maeFindTipsShown = [];
    GameState.data.blueprints.unlocked = ["cylinder_plans"];
    GameState.data.craft.revolverTier = 1;
    expect(GameState.blueprintMaeTip()).toMatch(/[Cc]ylinder plans/);
    GameState.data.craft.revolverTier = 3;
    expect(GameState.blueprintMaeTip() ?? "").not.toMatch(/[Cc]ylinder plans/);
    GameState.data.blueprints.unlocked = [];
    GameState.data.craft.revolverTier = 1;
  });

  it("stops the Marshal's tip once the Marshal's Colt is made", () => {
    GameState.data.maeFindTipsShown = [];
    GameState.data.blueprints.unlocked = ["marshal_plans"];
    GameState.data.craft.revolverTier = 4;
    expect(GameState.blueprintMaeTip() ?? "").not.toMatch(/Marshal/);
    GameState.data.blueprints.unlocked = [];
    GameState.data.craft.revolverTier = 1;
  });

  it("gives each find's tip once, then drops it", () => {
    GameState.data.maeFindTipsShown = [];
    GameState.data.blueprints.unlocked = ["stain_ledger"];
    const first = GameState.blueprintMaeTip();
    expect(first).toMatch(/Slate/);
    expect(first).not.toMatch(/paint tray/);
    expect(GameState.blueprintMaeTip() ?? "").not.toMatch(/Slate/);
    GameState.data.blueprints.unlocked = [];
    GameState.data.maeFindTipsShown = [];
  });
});
