/**
 * Foreman Mae — wanders the open center of town.
 * When Mae's Foreman Hut is placed she mostly stays at/inside it,
 * with occasional short walks outside nearby (daily-routine seed).
 * Talk range uses her live tile (Chebyshev ≤ 1), same idea as gates.
 */

import Phaser from "phaser";
import { BUILDINGS } from "../data/buildings";
import {
  footprintTiles,
  inBounds,
  isBorder,
  isReservedPortal,
  MAP_H,
  MAP_W,
  TILE,
} from "../data/townGrid";
import { GameState, type PlacedBuilding } from "../GameState";

const WALK_SPEED = 42;
/** Pause between plaza steps */
const IDLE_MS_MIN = 900;
const IDLE_MS_MAX = 2200;
/** Longer linger when she's home at the hut */
const HUT_IDLE_MS_MIN = 2800;
const HUT_IDLE_MS_MAX = 5500;
/** Chance to step outside nearby instead of staying on the hut */
const OUTSIDE_WALK_CHANCE = 0.22;

export class TownNpc {
  readonly sprite: Phaser.GameObjects.Image;
  readonly label: Phaser.GameObjects.Text;
  private targetGx: number;
  private targetGy: number;
  private idleUntil = 0;
  private paused = false;

  constructor(scene: Phaser.Scene) {
    const start =
      this.pickHutHomeTile() ??
      this.pickWalkableNearCenter() ?? { gx: 5, gy: 5 };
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

    // Arrived — idle, then pick next spot
    this.sprite.setPosition(tx, ty);
    if (time < this.idleUntil) return;

    const next = this.pickNextTile();
    if (next) {
      this.targetGx = next.gx;
      this.targetGy = next.gy;
    }

    const atHut = this.isOnHutTile(this.targetGx, this.targetGy);
    const idleMin = atHut ? HUT_IDLE_MS_MIN : IDLE_MS_MIN;
    const idleMax = atHut ? HUT_IDLE_MS_MAX : IDLE_MS_MAX;
    this.idleUntil = time + idleMin + Math.random() * (idleMax - idleMin);
  }

  private getHutPlacement(): PlacedBuilding | null {
    return (
      GameState.data.placements.find((p) => p.buildingId === "maes_hut") ??
      null
    );
  }

  private hutFootprintTiles(): Array<{ gx: number; gy: number }> {
    const hut = this.getHutPlacement();
    if (!hut) return [];
    const { w, h } = GameState.footprintFor(hut.buildingId, hut.rotation);
    return footprintTiles(hut.gx, hut.gy, w, h);
  }

  private isOnHutTile(gx: number, gy: number): boolean {
    return this.hutFootprintTiles().some((t) => t.gx === gx && t.gy === gy);
  }

  /**
   * With a hut: mostly stay on hut tiles; sometimes walk a nearby outdoor tile.
   * Without a hut: keep roaming the plaza.
   */
  private pickNextTile(): { gx: number; gy: number } | null {
    const hut = this.getHutPlacement();
    if (hut) {
      const home = this.hutFootprintTiles();
      const outside = this.tilesNearHut(hut.gx, hut.gy, 2).filter(
        (t) => !this.isOnHutTile(t.gx, t.gy),
      );

      const goOutside =
        outside.length > 0 && Math.random() < OUTSIDE_WALK_CHANCE;
      const pool = goOutside ? outside : home.length > 0 ? home : outside;
      if (pool.length === 0) return null;

      const others = pool.filter(
        (c) => c.gx !== this.targetGx || c.gy !== this.targetGy,
      );
      const pick = others.length > 0 ? others : pool;
      return pick[Math.floor(Math.random() * pick.length)] ?? null;
    }

    const candidates = this.walkableCenterTiles();
    if (candidates.length === 0) return null;
    const others = candidates.filter(
      (c) => c.gx !== this.targetGx || c.gy !== this.targetGy,
    );
    const pool = others.length > 0 ? others : candidates;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private pickHutHomeTile(): { gx: number; gy: number } | null {
    const home = this.hutFootprintTiles();
    if (home.length === 0) return null;
    // Prefer a "door" tile — bottom row of the (rotated) footprint
    const hut = this.getHutPlacement()!;
    const { h } = GameState.footprintFor(hut.buildingId, hut.rotation);
    const doorRow = home.filter((t) => t.gy === hut.gy + h - 1);
    const pool = doorRow.length > 0 ? doorRow : home;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private pickWalkableNearCenter(): { gx: number; gy: number } | null {
    const tiles = this.walkableCenterTiles();
    if (tiles.length === 0) return null;
    tiles.sort(
      (a, b) =>
        Math.hypot(a.gx - 5, a.gy - 5) - Math.hypot(b.gx - 5, b.gy - 5),
    );
    return tiles[0] ?? null;
  }

  /** Outdoor tiles within Chebyshev radius of the hut (not other buildings). */
  private tilesNearHut(
    hutGx: number,
    hutGy: number,
    radius: number,
  ): Array<{ gx: number; gy: number }> {
    const hut = this.getHutPlacement();
    const { w, h } = hut
      ? GameState.footprintFor(hut.buildingId, hut.rotation)
      : BUILDINGS.maes_hut.footprint;
    const cx = hutGx + w / 2;
    const cy = hutGy + h / 2;
    const out: Array<{ gx: number; gy: number }> = [];
    for (let gy = hutGy - radius; gy < hutGy + h + radius; gy++) {
      for (let gx = hutGx - radius; gx < hutGx + w + radius; gx++) {
        if (!inBounds(gx, gy)) continue;
        if (isBorder(gx, gy)) continue;
        if (isReservedPortal(gx, gy)) continue;
        // Allow hut footprint; skip other buildings
        if (
          GameState.isBuildingTile(gx, gy) &&
          !this.isOnHutTile(gx, gy)
        ) {
          continue;
        }
        const cheb = Math.max(
          Math.abs(gx + 0.5 - cx),
          Math.abs(gy + 0.5 - cy),
        );
        if (cheb > radius + 0.5) continue;
        out.push({ gx, gy });
      }
    }
    return out;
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
