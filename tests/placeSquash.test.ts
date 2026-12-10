import { describe, it, expect } from "vitest";
import { GameState } from "../src/game/GameState";

describe("placement feedback", () => {
  it("hands the new placement to the town once, then clears", () => {
    GameState.noteRecentPlacement(42);
    expect(GameState.takeRecentPlacement()).toBe(42);
    expect(GameState.takeRecentPlacement()).toBeNull();
  });

  it("ignores a missing placement id", () => {
    GameState.noteRecentPlacement(undefined);
    expect(GameState.takeRecentPlacement()).toBeNull();
  });
});
