import { beforeEach, describe, expect, it } from "vitest";
import { GameState } from "../src/game/GameState";

function place(id: string, phase?: "site" | "complete"): void {
  GameState.data.placements.push({
    id: GameState.data.nextPlacementId++,
    buildingId: id as never,
    gx: 2,
    gy: 2,
    rotation: 0,
    ...(phase ? { phase } : {}),
  });
}

describe("build menu unlocks", () => {
  beforeEach(() => {
    GameState.data.placements = [];
    GameState.data.dungeon.deepestFloor = 0;
  });

  it("starts with only the campfire open", () => {
    expect(GameState.buildUnlockHint("campfire")).toBeNull();
    expect(GameState.buildUnlockHint("saloon")).not.toBeNull();
    expect(GameState.buildUnlockHint("stash")).not.toBeNull();
  });

  it("opens the stash and wagon pad after the campfire", () => {
    place("campfire");
    expect(GameState.buildUnlockHint("stash")).toBeNull();
    expect(GameState.buildUnlockHint("caravan_pad")).toBeNull();
    expect(GameState.buildUnlockHint("saloon")).not.toBeNull();
  });

  it("walks the ladder: pad, saloon, workshop, trading post", () => {
    place("campfire");
    place("caravan_pad");
    expect(GameState.buildUnlockHint("saloon")).toBeNull();
    expect(GameState.buildUnlockHint("workshop")).not.toBeNull();
    place("saloon", "site");
    expect(GameState.buildUnlockHint("workshop")).not.toBeNull();
    GameState.data.placements.find((p) => p.buildingId === "saloon")!.phase =
      "complete";
    expect(GameState.buildUnlockHint("workshop")).toBeNull();
    expect(GameState.buildUnlockHint("trading_post")).not.toBeNull();
  });

  it("opens the well after the first Cave floor", () => {
    place("campfire");
    expect(GameState.buildUnlockHint("well")).not.toBeNull();
    GameState.data.dungeon.deepestFloor = 1;
    expect(GameState.buildUnlockHint("well")).toBeNull();
  });
});
