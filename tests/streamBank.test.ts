import { describe, expect, it } from "vitest";
import { isStreamBankTile, isStreamTile, streamXf } from "../src/game/data/townGrid";

describe("creek banks", () => {
  it("covers every water tile and the banks on either side", () => {
    for (let gy = 1; gy <= 8; gy++) {
      for (let gx = 1; gx <= 12; gx++) {
        if (isStreamTile(gx, gy)) expect(isStreamBankTile(gx, gy)).toBe(true);
      }
      const c = Math.floor(streamXf(gy) + 0.5);
      // the tile just beside the water sits on the cut bank
      expect(isStreamBankTile(c - 1, gy) || isStreamBankTile(c + 1, gy)).toBe(true);
    }
  });

  it("leaves tiles well clear of the creek free", () => {
    expect(isStreamBankTile(1, 3) || isStreamBankTile(12, 3)).toBe(false);
  });
});
