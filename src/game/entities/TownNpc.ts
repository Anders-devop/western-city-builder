/**
 * Foreman Mae — outdoor wanderer by day; inside her hut evenings/nights.
 * When indoors she is hidden in the town view (visible only in Interior).
 * Talk range uses her live outdoor tile (Chebyshev ≤ 1).
 */

import Phaser from "phaser";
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
import { maeIsIndoors } from "../systems/townTime";

const WALK_SPEED = 42;
/** Pause between plaza / yard steps */
const IDLE_MS_MIN = 900;
const IDLE_MS_MAX = 2200;
/** Slightly longer linger near the hut door during daytime */
const NEAR_HUT_IDLE_MS_MIN = 1600;
const NEAR_HUT_IDLE_MS_MAX = 3200;

export class TownNpc {
  readonly sprite: Phaser.GameObjects.Image;
  readonly label: Phaser.GameObjects.Text;
  private targetGx: number;
  private targetGy: number;
  private idleUntil = 0;
  private paused = false;
  private outdoorsVisible = true;

  constructor(scene: Phaser.Scene) {
    const start =
      this.pickOutdoorStart() ??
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
    this.applyOutdoorVisibility();
  }

  get gx(): number {
    return Math.floor(this.sprite.x / TILE);
  }

  get gy(): number {
    return Math.floor(this.sprite.y / TILE);
  }

  /** True when Mae should appear in the outdoor town (daytime, or no hut). */
  isOutdoorsVisible(): boolean {
    return this.outdoorsVisible;
  }

  /** Freeze while the player is talking to her. */
  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Chebyshev ≤ 1 against Mae's outdoor tile — false when she's indoors. */
  isNear(px: number, py: number): boolean {
    if (!this.outdoorsVisible) return false;
    const pgx = Math.floor(px / TILE);
    const pgy = Math.floor(py / TILE);
    return Math.max(Math.abs(pgx - this.gx), Math.abs(pgy - this.gy)) <= 1;
  }

  update(time: number, delta: number): void {
    this.applyOutdoorVisibility();
    this.label.setPosition(this.sprite.x, this.sprite.y - 28);
    if (!this.outdoorsVisible || this.paused) return;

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

    this.sprite.setPosition(tx, ty);
    if (time < this.idleUntil) return;

    const next = this.pickNextTile();
    if (next) {
      this.targetGx = next.gx;
      this.targetGy = next.gy;
    }

    const nearHut = this.isNearHutYard(this.targetGx, this.targetGy);
    const idleMin = nearHut ? NEAR_HUT_IDLE_MS_MIN : IDLE_MS_MIN;
    const idleMax = nearHut ? NEAR_HUT_IDLE_MS_MAX : IDLE_MS_MAX;
    this.idleUntil = time + idleMin + Math.random() * (idleMax - idleMin);
  }

  private applyOutdoorVisibility(): void {
    const indoors = maeIsIndoors(this.hasHut());
    this.outdoorsVisible = !indoors;
    this.sprite.setVisible(this.outdoorsVisible);
    this.label.setVisible(this.outdoorsVisible);
  }

  private hasHut(): boolean {
    return this.getHutPlacement() !== null;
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

  /** Daytime start: outdoor tile by the hut door, else plaza. */
  private pickOutdoorStart(): { gx: number; gy: number } | null {
    const hut = this.getHutPlacement();
    if (!hut) return null;
    const yard = this.outdoorTilesNearHut(2);
    if (yard.length === 0) return null;
    const { h } = GameState.footprintFor(hut.buildingId, hut.rotation);
    const doorGy = hut.gy + h;
    const doorSide = yard.filter((t) => t.gy === doorGy || t.gy === doorGy - 1);
    const pool = doorSide.length > 0 ? doorSide : yard;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  /**
   * With a hut (day): wander outdoor tiles near the hut — never on the footprint.
   * Without a hut: roam the plaza.
   */
  private pickNextTile(): { gx: number; gy: number } | null {
    const hut = this.getHutPlacement();
    if (hut) {
      const yard = this.outdoorTilesNearHut(3);
      if (yard.length === 0) return this.pickWalkableNearCenter();
      const others = yard.filter(
        (c) => c.gx !== this.targetGx || c.gy !== this.targetGy,
      );
      const pool = others.length > 0 ? others : yard;
      return pool[Math.floor(Math.random() * pool.length)] ?? null;
    }

    const candidates = this.walkableCenterTiles();
    if (candidates.length === 0) return null;
    const others = candidates.filter(
      (c) => c.gx !== this.targetGx || c.gy !== this.targetGy,
    );
    const pool = others.length > 0 ? others : candidates;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private isNearHutYard(gx: number, gy: number): boolean {
    return this.outdoorTilesNearHut(2).some((t) => t.gx === gx && t.gy === gy);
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

  /** Outdoor tiles within Chebyshev radius of the hut (not buildings / fence). */
  private outdoorTilesNearHut(
    radius: number,
  ): Array<{ gx: number; gy: number }> {
    const hut = this.getHutPlacement();
    if (!hut) return [];
    const { w, h } = GameState.footprintFor(hut.buildingId, hut.rotation);
    const cx = hut.gx + w / 2;
    const cy = hut.gy + h / 2;
    const out: Array<{ gx: number; gy: number }> = [];
    for (let gy = hut.gy - radius; gy < hut.gy + h + radius; gy++) {
      for (let gx = hut.gx - radius; gx < hut.gx + w + radius; gx++) {
        if (!inBounds(gx, gy)) continue;
        if (isBorder(gx, gy)) continue;
        if (isReservedPortal(gx, gy)) continue;
        if (this.isOnHutTile(gx, gy)) continue;
        if (GameState.isBuildingTile(gx, gy)) continue;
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
