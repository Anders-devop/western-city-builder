/**
 * Foreman Mae — wanders the open center of town.
 * Talk range uses her live tile (Chebyshev ≤ 1), same idea as gates.
 */

import Phaser from "phaser";
import { BUILDINGS } from "../data/buildings";
import { isBorder, isReservedPortal, MAP_H, MAP_W, TILE } from "../data/townGrid";
import { GameState } from "../GameState";

const WALK_SPEED = 42;
/** Pause between steps so she feels like she's inspecting the yard */
const IDLE_MS_MIN = 900;
const IDLE_MS_MAX = 2200;

export class TownNpc {
  readonly sprite: Phaser.GameObjects.Image;
  readonly label: Phaser.GameObjects.Text;
  private targetGx: number;
  private targetGy: number;
  private idleUntil = 0;
  private paused = false;

  constructor(scene: Phaser.Scene) {
    const start = this.pickWalkableNearCenter() ?? { gx: 5, gy: 5 };
    this.targetGx = start.gx;
    this.targetGy = start.gy;
    const x = (start.gx + 0.5) * TILE;
    const y = (start.gy + 0.5) * TILE;

    this.sprite = scene.add
      .image(x, y, "npc-builder")
      .setDisplaySize(40, 44)
      .setDepth(6);

    this.label = scene.add
      .text(x, y - 28, "Mae", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "11px",
        color: "#f0d9b5",
        backgroundColor: "#00000088",
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(7);

    this.idleUntil = scene.time.now + 400;
  }

  get gx(): number {
    return Math.floor(this.sprite.x / TILE);
  }

  get gy(): number {
    return Math.floor(this.sprite.y / TILE);
  }

  /** Freeze while the player is talking to her. */
  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Chebyshev ≤ 1 against Mae's current tile. */
  isNear(px: number, py: number): boolean {
    const pgx = Math.floor(px / TILE);
    const pgy = Math.floor(py / TILE);
    return Math.max(Math.abs(pgx - this.gx), Math.abs(pgy - this.gy)) <= 1;
  }

  update(time: number, delta: number): void {
    this.label.setPosition(this.sprite.x, this.sprite.y - 28);
    if (this.paused) return;

    const tx = (this.targetGx + 0.5) * TILE;
    const ty = (this.targetGy + 0.5) * TILE;
    const dx = tx - this.sprite.x;
    const dy = ty - this.sprite.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 2) {
      const step = (WALK_SPEED * delta) / 1000;
      const nx = dx / dist;
      const ny = dy / dist;
      this.sprite.x += nx * Math.min(step, dist);
      this.sprite.y += ny * Math.min(step, dist);
      if (nx < -0.05) this.sprite.setFlipX(true);
      else if (nx > 0.05) this.sprite.setFlipX(false);
      return;
    }

    // Arrived — idle, then pick a new center tile
    this.sprite.setPosition(tx, ty);
    if (time < this.idleUntil) return;

    const next = this.pickNextTile();
    if (next) {
      this.targetGx = next.gx;
      this.targetGy = next.gy;
    }
    this.idleUntil =
      time + IDLE_MS_MIN + Math.random() * (IDLE_MS_MAX - IDLE_MS_MIN);
  }

  private pickNextTile(): { gx: number; gy: number } | null {
    const candidates = this.walkableCenterTiles();
    if (candidates.length === 0) return null;

    // Prefer a different tile than the one she's on
    const others = candidates.filter(
      (c) => c.gx !== this.targetGx || c.gy !== this.targetGy,
    );
    const pool = others.length > 0 ? others : candidates;

    // If Mae's hut exists, bias toward tiles near it (still center-ish)
    const hut = GameState.data.placements.find((p) => p.buildingId === "maes_hut");
    if (hut) {
      const def = BUILDINGS.maes_hut;
      const hx = hut.gx + def.footprint.w / 2;
      const hy = hut.gy + def.footprint.h / 2;
      pool.sort(
        (a, b) =>
          Math.hypot(a.gx + 0.5 - hx, a.gy + 0.5 - hy) -
          Math.hypot(b.gx + 0.5 - hx, b.gy + 0.5 - hy),
      );
      // Pick among the closer half so she still moves
      const near = pool.slice(0, Math.max(3, Math.ceil(pool.length / 2)));
      return near[Math.floor(Math.random() * near.length)] ?? null;
    }

    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private pickWalkableNearCenter(): { gx: number; gy: number } | null {
    const tiles = this.walkableCenterTiles();
    if (tiles.length === 0) return null;
    // Prefer true center
    tiles.sort(
      (a, b) =>
        Math.hypot(a.gx - 5, a.gy - 5) - Math.hypot(b.gx - 5, b.gy - 5),
    );
    return tiles[0] ?? null;
  }

  /** Open tiles in the town plaza (not fence, gates, or buildings). */
  private walkableCenterTiles(): Array<{ gx: number; gy: number }> {
    const out: Array<{ gx: number; gy: number }> = [];
    for (let gy = 3; gy <= MAP_H - 4; gy++) {
      for (let gx = 3; gx <= MAP_W - 4; gx++) {
        if (isBorder(gx, gy)) continue;
        if (isReservedPortal(gx, gy)) continue;
        if (GameState.isBuildingTile(gx, gy)) continue;
        out.push({ gx, gy });
      }
    }
    return out;
  }
}
