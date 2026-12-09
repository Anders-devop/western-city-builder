import { describe, it, expect } from "vitest";
import { GameState } from "../src/game/GameState";

describe("cave floor pick", () => {
  it("offers only floors reached so far", () => {
    GameState.data.dungeon.deepestFloor = 0;
    GameState.data.dungeon.currentFloor = 1;
    expect(GameState.caveReachableFloors()).toEqual([1]);
    GameState.data.dungeon.deepestFloor = 3;
    GameState.data.dungeon.currentFloor = 4;
    expect(GameState.caveReachableFloors()).toEqual([1, 2, 3, 4]);
  });

  it("starts on the picked floor once, then falls back to the frontier", () => {
    GameState.data.dungeon.deepestFloor = 3;
    GameState.data.dungeon.currentFloor = 4;
    GameState.setCaveEntryFloor(2);
    expect(GameState.takeCaveEntryFloor()).toBe(2);
    expect(GameState.takeCaveEntryFloor()).toBe(4);
  });
});
