import { describe, expect, it } from "vitest";
import { TILE } from "../src/game/data/townGrid";
import {
  isTownTileTaken,
  registerTownActor,
  type GridStepSprite,
} from "../src/game/systems/outdoorGridStep";

function sprite(gx: number, gy: number): GridStepSprite & { visible: boolean } {
  return {
    x: (gx + 0.5) * TILE,
    y: (gy + 0.5) * TILE,
    visible: true,
    setPosition(x: number, y: number) {
      this.x = x;
      this.y = y;
      return this;
    },
    setFlipX() {
      return this;
    },
  } as GridStepSprite & { visible: boolean };
}

describe("town actors block tiles", () => {
  it("an NPC blocks its own tile for others but not for itself", () => {
    const npc = sprite(20, 20);
    registerTownActor(npc, "npc");
    expect(isTownTileTaken({ gx: 20, gy: 20 })).toBe(true);
    expect(isTownTileTaken({ gx: 20, gy: 20 }, npc)).toBe(false);
  });
  it("the player blocks the tile and its neighbours", () => {
    const player = sprite(40, 40);
    registerTownActor(player, "player");
    expect(isTownTileTaken({ gx: 41, gy: 41 })).toBe(true);
    expect(isTownTileTaken({ gx: 42, gy: 40 })).toBe(false);
  });
  it("hidden actors don't block", () => {
    const npc = sprite(60, 60);
    npc.visible = false;
    registerTownActor(npc, "npc");
    expect(isTownTileTaken({ gx: 60, gy: 60 })).toBe(false);
  });
});
