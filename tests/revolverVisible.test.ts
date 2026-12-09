import { describe, it, expect } from "vitest";
import { GameState } from "../src/game/GameState";

describe("revolver upgrade visibility", () => {
  it("names the next tune-up and says why it is locked", () => {
    GameState.data.craft.revolverTier = 1;
    expect(GameState.nextRevolverTuneId()).toBe("revolver_t2");
    expect(GameState.revolverLockReason("revolver_t2")).toMatch(/barrel sketch/);
  });

  it("returns no next tune-up once the revolver is fully upgraded", () => {
    GameState.data.craft.revolverTier = 4;
    expect(GameState.nextRevolverTuneId()).toBeNull();
    GameState.data.craft.revolverTier = 1;
  });
});
