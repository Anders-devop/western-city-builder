/**
 * Lure A barkeeper — stands near the Saloon once they have moved in.
 * No permanent world name tag beyond a soft Mae-style label (NPC only).
 */

import Phaser from "phaser";
import { footprintTiles, TILE } from "../data/townGrid";
import { GameState, type PlacedBuilding } from "../GameState";

export class BarkeeperNpc {
  readonly sprite: Phaser.GameObjects.Image;
  readonly label: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    const spot = this.pickStandSpot() ?? { x: 5.5 * TILE, y: 4.5 * TILE };
    this.sprite = scene.add
      .image(spot.x, spot.y, "npc-barkeeper")
      .setDisplaySize(40, 44)
      .setDepth(6);

    // Soft NPC nameplate only (not a building/lot tag)
    this.label = scene.add
      .text(spot.x, spot.y - 28, "Barkeeper", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: "#f0d9b5",
        backgroundColor: "#00000088",
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(7);
  }

  get gx(): number {
    return Math.floor(this.sprite.x / TILE);
  }

  get gy(): number {
    return Math.floor(this.sprite.y / TILE);
  }

  isNear(px: number, py: number): boolean {
    const pgx = Math.floor(px / TILE);
    const pgy = Math.floor(py / TILE);
    return Math.max(Math.abs(pgx - this.gx), Math.abs(pgy - this.gy)) <= 1;
  }

  destroy(): void {
    this.sprite.destroy();
    this.label.destroy();
  }

  private getSaloon(): PlacedBuilding | null {
    return (
      GameState.data.placements.find((p) => p.buildingId === "saloon") ?? null
    );
  }

  /** Prefer a walkable tile just south of the Saloon door. */
  private pickStandSpot(): { x: number; y: number } | null {
    const saloon = this.getSaloon();
    if (!saloon) return null;
    const { w, h } = GameState.footprintFor(saloon.buildingId, saloon.rotation);
    const doorGy = saloon.gy + h;
    const midGx = saloon.gx + Math.floor(w / 2);
    const candidates = [
      { gx: midGx, gy: doorGy },
      { gx: midGx - 1, gy: doorGy },
      { gx: midGx + 1, gy: doorGy },
      { gx: midGx, gy: doorGy + 1 },
    ];
    for (const c of candidates) {
      if (GameState.isBuildingTile(c.gx, c.gy)) continue;
      // Don't stand on hut footprint tiles either
      const hut = GameState.data.placements.find((p) => p.buildingId === "maes_hut");
      if (hut) {
        const hf = GameState.footprintFor(hut.buildingId, hut.rotation);
        const onHut = footprintTiles(hut.gx, hut.gy, hf.w, hf.h).some(
          (t) => t.gx === c.gx && t.gy === c.gy,
        );
        if (onHut) continue;
      }
      return { x: (c.gx + 0.5) * TILE, y: (c.gy + 0.5) * TILE };
    }
    // Fallback: center of saloon south edge in world space
    return {
      x: (saloon.gx + w / 2) * TILE,
      y: (saloon.gy + h + 0.5) * TILE,
    };
  }
}
