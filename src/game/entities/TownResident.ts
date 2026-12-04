/**
 * Settled resident — Mae-parity day/evening/night.
 * Day: outdoors near dayAnchor (porch / workplace yard).
 * Evening + Night: indoors at hangout (hidden outdoors).
 *
 * Barkeeper: dayAnchor = hangout = Saloon.
 * Smith: dayAnchor = hangout = Workshop.
 * Trader: dayAnchor = hangout = Trading Post.
 * Rust (D3): dayAnchor = Cabin, hangout = Saloon — home ≠ Saloon.
 * No permanent name tag — floating A marks talk when nearby.
 */

import Phaser from "phaser";
import {
  footprintTiles,
  inBounds,
  isBorder,
  isReservedTownProp,
  TILE,
} from "../data/townGrid";
import type { BuildingId } from "../data/buildings";
import { GameState, type PlacedBuilding } from "../GameState";
import { residentScheduleIndoors } from "../systems/townTime";

const WALK_SPEED = 38;
const IDLE_MS_MIN = 1000;
const IDLE_MS_MAX = 2400;
const NEAR_ANCHOR_IDLE_MS_MIN = 1800;
const NEAR_ANCHOR_IDLE_MS_MAX = 3400;

export interface TownResidentOpts {
  /** Save key in lure.settledSpecialists / recipe id */
  recipeId: string;
  /**
   * Day outdoor wander center (cabin porch for Rust, Saloon for barkeeper).
   */
  dayAnchorId: BuildingId;
  /**
   * Eve/Night indoor hangout. Defaults to dayAnchorId when omitted.
   * Rust: Saloon. Barkeeper: Saloon.
   */
  hangoutId?: BuildingId;
  /**
   * Outdoor Chebyshev wander radius from the day anchor.
   * Rust porch: ~1. Barkeeper yard: ~3 (default).
   */
  wanderRadius?: number;
  /** Phaser texture key (silhouette). */
  textureKey: string;
  /** Tint for distinct silhouette vs Mae. */
  tint?: number;
}

export class TownResident {
  readonly sprite: Phaser.GameObjects.Image;
  readonly recipeId: string;
  readonly dayAnchorId: BuildingId;
  readonly hangoutId: BuildingId;
  private readonly wanderRadius: number;
  private targetGx: number;
  private targetGy: number;
  private idleUntil = 0;
  private paused = false;
  private outdoorsVisible = true;

  constructor(scene: Phaser.Scene, opts: TownResidentOpts) {
    this.recipeId = opts.recipeId;
    this.dayAnchorId = opts.dayAnchorId;
    this.hangoutId = opts.hangoutId ?? opts.dayAnchorId;
    this.wanderRadius = opts.wanderRadius ?? 3;

    const start =
      this.pickOutdoorStart() ??
      this.pickWalkableNearAnchor() ?? { gx: 5, gy: 5 };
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

    const nearAnchor = this.isNearAnchorYard(this.targetGx, this.targetGy);
    const idleMin = nearAnchor ? NEAR_ANCHOR_IDLE_MS_MIN : IDLE_MS_MIN;
    const idleMax = nearAnchor ? NEAR_ANCHOR_IDLE_MS_MAX : IDLE_MS_MAX;
    this.idleUntil = time + idleMin + Math.random() * (idleMax - idleMin);
  }

  private applyOutdoorVisibility(): void {
    const indoors = residentScheduleIndoors(this.hasHangout());
    this.outdoorsVisible = !indoors;
    this.sprite.setVisible(this.outdoorsVisible);
  }

  private hasHangout(): boolean {
    const p = this.getHangout();
    return !!p && (p.phase ?? "complete") === "complete";
  }

  private getDayAnchor(): PlacedBuilding | null {
    return (
      GameState.data.placements.find(
        (p) => p.buildingId === this.dayAnchorId,
      ) ?? null
    );
  }

  private getHangout(): PlacedBuilding | null {
    return (
      GameState.data.placements.find(
        (p) => p.buildingId === this.hangoutId,
      ) ?? null
    );
  }

  private anchorFootprintTiles(): Array<{ gx: number; gy: number }> {
    const anchor = this.getDayAnchor();
    if (!anchor) return [];
    const { w, h } = GameState.footprintFor(anchor.buildingId, anchor.rotation);
    return footprintTiles(anchor.gx, anchor.gy, w, h);
  }

  private isOnAnchorTile(gx: number, gy: number): boolean {
    return this.anchorFootprintTiles().some(
      (t) => t.gx === gx && t.gy === gy,
    );
  }

  private pickOutdoorStart(): { gx: number; gy: number } | null {
    const anchor = this.getDayAnchor();
    if (!anchor) return null;
    const startR = Math.max(1, Math.min(2, this.wanderRadius));
    const yard = this.outdoorTilesNearAnchor(startR);
    if (yard.length === 0) return null;
    const { h } = GameState.footprintFor(anchor.buildingId, anchor.rotation);
    const doorGy = anchor.gy + h;
    const doorSide = yard.filter(
      (t) => t.gy === doorGy || t.gy === doorGy - 1,
    );
    const pool = doorSide.length > 0 ? doorSide : yard;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private pickNextTile(): { gx: number; gy: number } | null {
    const yard = this.outdoorTilesNearAnchor(this.wanderRadius);
    if (yard.length === 0) return this.pickWalkableNearAnchor();
    const others = yard.filter(
      (c) => c.gx !== this.targetGx || c.gy !== this.targetGy,
    );
    const pool = others.length > 0 ? others : yard;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private isNearAnchorYard(gx: number, gy: number): boolean {
    const nearR = Math.max(1, Math.min(2, this.wanderRadius));
    return this.outdoorTilesNearAnchor(nearR).some(
      (t) => t.gx === gx && t.gy === gy,
    );
  }

  private pickWalkableNearAnchor(): { gx: number; gy: number } | null {
    const anchor = this.getDayAnchor();
    if (!anchor) return null;
    const { w, h } = GameState.footprintFor(anchor.buildingId, anchor.rotation);
    const cx = anchor.gx + w / 2;
    const cy = anchor.gy + h / 2;
    const tiles = this.outdoorTilesNearAnchor(
      Math.max(this.wanderRadius, 2),
    );
    if (tiles.length === 0) return null;
    tiles.sort(
      (a, b) =>
        Math.hypot(a.gx - cx, a.gy - cy) - Math.hypot(b.gx - cx, b.gy - cy),
    );
    return tiles[0] ?? null;
  }

  private outdoorTilesNearAnchor(
    radius: number,
  ): Array<{ gx: number; gy: number }> {
    const anchor = this.getDayAnchor();
    if (!anchor) return [];
    const { w, h } = GameState.footprintFor(anchor.buildingId, anchor.rotation);
    const cx = anchor.gx + w / 2;
    const cy = anchor.gy + h / 2;
    const out: Array<{ gx: number; gy: number }> = [];
    for (let gy = anchor.gy - radius; gy < anchor.gy + h + radius; gy++) {
      for (let gx = anchor.gx - radius; gx < anchor.gx + w + radius; gx++) {
        if (!inBounds(gx, gy)) continue;
        if (isBorder(gx, gy)) continue;
        if (isReservedTownProp(gx, gy)) continue;
        if (this.isOnAnchorTile(gx, gy)) continue;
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
