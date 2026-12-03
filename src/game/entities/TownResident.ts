/**
 * Workplace resident (barkeeper, etc.) — Mae-parity day/evening/night.
 * Day: outdoors near their building. Evening + Night: indoors (hidden outdoors).
 * No permanent name tag — floating A marks talk when nearby.
 */

import Phaser from "phaser";
import {
  footprintTiles,
  inBounds,
  isBorder,
  isReservedPortal,
  TILE,
} from "../data/townGrid";
import type { BuildingId } from "../data/buildings";
import { GameState, type PlacedBuilding } from "../GameState";
import { residentIsIndoors } from "../systems/townTime";

const WALK_SPEED = 38;
const IDLE_MS_MIN = 1000;
const IDLE_MS_MAX = 2400;
const NEAR_WORK_IDLE_MS_MIN = 1800;
const NEAR_WORK_IDLE_MS_MAX = 3400;

export interface TownResidentOpts {
  /** Save key in lure.settledSpecialists / recipe id */
  recipeId: string;
  workplaceId: BuildingId;
  /** Phaser texture key (silhouette). */
  textureKey: string;
  /** Tint for distinct silhouette vs Mae. */
  tint?: number;
}

export class TownResident {
  readonly sprite: Phaser.GameObjects.Image;
  readonly recipeId: string;
  readonly workplaceId: BuildingId;
  private targetGx: number;
  private targetGy: number;
  private idleUntil = 0;
  private paused = false;
  private outdoorsVisible = true;

  constructor(scene: Phaser.Scene, opts: TownResidentOpts) {
    this.recipeId = opts.recipeId;
    this.workplaceId = opts.workplaceId;

    const start =
      this.pickOutdoorStart() ??
      this.pickWalkableNearWorkplace() ?? { gx: 5, gy: 5 };
    this.targetGx = start.gx;
    this.targetGy = start.gy;
    const x = (start.gx + 0.5) * TILE;
    const y = (start.gy + 0.5) * TILE;

    this.sprite = scene.add
      .image(x, y, opts.textureKey)
      .setDisplaySize(40, 44)
      .setDepth(6);
    if (opts.tint != null) this.sprite.setTint(opts.tint);

    this.idleUntil = scene.time.now + 400;
    this.applyOutdoorVisibility();
  }

  get gx(): number {
    return Math.floor(this.sprite.x / TILE);
  }

  get gy(): number {
    return Math.floor(this.sprite.y / TILE);
  }

  isOutdoorsVisible(): boolean {
    return this.outdoorsVisible;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Chebyshev ≤ 1 against outdoor tile — false when indoors. */
  isNear(px: number, py: number): boolean {
    if (!this.outdoorsVisible) return false;
    const pgx = Math.floor(px / TILE);
    const pgy = Math.floor(py / TILE);
    return Math.max(Math.abs(pgx - this.gx), Math.abs(pgy - this.gy)) <= 1;
  }

  update(time: number, delta: number): void {
    this.applyOutdoorVisibility();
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

    const nearWork = this.isNearWorkplaceYard(this.targetGx, this.targetGy);
    const idleMin = nearWork ? NEAR_WORK_IDLE_MS_MIN : IDLE_MS_MIN;
    const idleMax = nearWork ? NEAR_WORK_IDLE_MS_MAX : IDLE_MS_MAX;
    this.idleUntil = time + idleMin + Math.random() * (idleMax - idleMin);
  }

  private applyOutdoorVisibility(): void {
    const indoors = residentIsIndoors(this.hasWorkplace());
    this.outdoorsVisible = !indoors;
    this.sprite.setVisible(this.outdoorsVisible);
  }

  private hasWorkplace(): boolean {
    const p = this.getWorkplace();
    return !!p && (p.phase ?? "complete") === "complete";
  }

  private getWorkplace(): PlacedBuilding | null {
    return (
      GameState.data.placements.find(
        (p) => p.buildingId === this.workplaceId,
      ) ?? null
    );
  }

  private workplaceFootprintTiles(): Array<{ gx: number; gy: number }> {
    const work = this.getWorkplace();
    if (!work) return [];
    const { w, h } = GameState.footprintFor(work.buildingId, work.rotation);
    return footprintTiles(work.gx, work.gy, w, h);
  }

  private isOnWorkplaceTile(gx: number, gy: number): boolean {
    return this.workplaceFootprintTiles().some(
      (t) => t.gx === gx && t.gy === gy,
    );
  }

  private pickOutdoorStart(): { gx: number; gy: number } | null {
    const work = this.getWorkplace();
    if (!work) return null;
    const yard = this.outdoorTilesNearWorkplace(2);
    if (yard.length === 0) return null;
    const { h } = GameState.footprintFor(work.buildingId, work.rotation);
    const doorGy = work.gy + h;
    const doorSide = yard.filter(
      (t) => t.gy === doorGy || t.gy === doorGy - 1,
    );
    const pool = doorSide.length > 0 ? doorSide : yard;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private pickNextTile(): { gx: number; gy: number } | null {
    const yard = this.outdoorTilesNearWorkplace(3);
    if (yard.length === 0) return this.pickWalkableNearWorkplace();
    const others = yard.filter(
      (c) => c.gx !== this.targetGx || c.gy !== this.targetGy,
    );
    const pool = others.length > 0 ? others : yard;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private isNearWorkplaceYard(gx: number, gy: number): boolean {
    return this.outdoorTilesNearWorkplace(2).some(
      (t) => t.gx === gx && t.gy === gy,
    );
  }

  private pickWalkableNearWorkplace(): { gx: number; gy: number } | null {
    const work = this.getWorkplace();
    if (!work) return null;
    const { w, h } = GameState.footprintFor(work.buildingId, work.rotation);
    const cx = work.gx + w / 2;
    const cy = work.gy + h / 2;
    const tiles = this.outdoorTilesNearWorkplace(4);
    if (tiles.length === 0) return null;
    tiles.sort(
      (a, b) =>
        Math.hypot(a.gx - cx, a.gy - cy) - Math.hypot(b.gx - cx, b.gy - cy),
    );
    return tiles[0] ?? null;
  }

  private outdoorTilesNearWorkplace(
    radius: number,
  ): Array<{ gx: number; gy: number }> {
    const work = this.getWorkplace();
    if (!work) return [];
    const { w, h } = GameState.footprintFor(work.buildingId, work.rotation);
    const cx = work.gx + w / 2;
    const cy = work.gy + h / 2;
    const out: Array<{ gx: number; gy: number }> = [];
    for (let gy = work.gy - radius; gy < work.gy + h + radius; gy++) {
      for (let gx = work.gx - radius; gx < work.gx + w + radius; gx++) {
        if (!inBounds(gx, gy)) continue;
        if (isBorder(gx, gy)) continue;
        if (isReservedPortal(gx, gy)) continue;
        if (this.isOnWorkplaceTile(gx, gy)) continue;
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
}
