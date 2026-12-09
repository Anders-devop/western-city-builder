import { describe, expect, it } from "vitest";
import { GameState } from "../src/game/GameState";

describe("wish reward toast handoff", () => {
  it("is empty until a table want is finished", () => {
    expect(GameState.takePendingWishToast()).toBeNull();
  });

  it("is cleared once taken", () => {
    (GameState as unknown as { pendingWishToast: string | null }).pendingWishToast =
      "A stool, set out for you.";
    expect(GameState.takePendingWishToast()).toBe("A stool, set out for you.");
    expect(GameState.takePendingWishToast()).toBeNull();
  });
});
