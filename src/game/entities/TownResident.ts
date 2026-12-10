/**
 * Settled resident — job × time-of-day outdoor sprite (WES-89 / WES-144).
 * Day: outdoors near dayAnchor (porch / workplace yard) when the job is outdoors.
 * Eve/Night: indoors at hangout when the job table says indoors (hidden outdoors).
 * Housed Regulars hangout = own cabin (bed sleep); ops hangout = workplace.
 *
 * Schedules live in systems/npcRoutines.ts — not one-off Mae/Saloon special cases.
 * Outdoor move: tile-to-tile via shared town walkability (WES-129) — no footprint clip.
 * No permanent name tag — floating A marks talk when nearby.
 */

import { attachWalkAnim } from "../art/jrpgArt";
import Phaser from "phaser";
import {
  footprintTiles,
  TILE,
} from "../data/townGrid";
import type { BuildingId } from "../data/buildings";
import {
  isDoorPorchTile,
  preferDoorPorchTiles,
} from "../data/doorFacing";
import { GameState, type PlacedBuilding } from "../GameState";
import {
  jobIsOutdoors,
  routineForRecipe,
  type NpcJobId,
} from "../systems/npcRoutines";
import {
  isTownTileCrowded,
  OutdoorGridStepper,
  registerTownActor,
} from "../systems/outdoorGridStep";
import { isTownStopTile } from "../systems/townWalkability";
import { getTownPeriod } from "../systems/townTime";

const WALK_SPEED = 38;
const IDLE_MS_MIN = 1000;
const IDLE_MS_MAX = 2400;
const NEAR_ANCHOR_IDLE_MS_MIN = 1800;
const NEAR_ANCHOR_IDLE_MS_MAX = 3400;
/** Work linger — smith/trader/scout idle longer on the door-side work tile. */
const WORK_IDLE_MS_MIN = 2400;
const WORK_IDLE_MS_MAX = 4200;
const BLOCKED_RETRY_MS = 500;

export interface TownResidentOpts {
  /** Save key in lure.settledSpecialists / recipe id */
  recipeId: string;
  /**
   * Day outdoor wander center (cabin porch for Regulars; ops rarely outdoor after Day flip).
   * Defaults from npcRoutines when omitted.
   */
  dayAnchorId?: BuildingId;
  /**
   * Eve/Night indoor hangout. Defaults to dayAnchorId / routine hangout.
   * Rust/Cal: own cabin. Barkeeper: Saloon.
   */
  hangoutId?: BuildingId;
  /**
   * Outdoor Chebyshev wander radius from the day anchor.
   * Defaults from npcRoutines (Rust porch ~1, barkeeper ~3, smith/trader ~2).
   */
  wanderRadius?: number;
  /** Phaser texture key (silhouette). */
  textureKey?: string;
  /** Tint for distinct silhouette vs Mae. */
  tint?: number;
}

export class TownResident {
  readonly sprite: Phaser.GameObjects.Image;
  readonly recipeId: string;
  readonly jobId: NpcJobId | null;
  readonly dayAnchorId: BuildingId;
  readonly hangoutId: BuildingId;
  private readonly wanderRadius: number;
  /** One townsperson in three roams the yard by day; the rest keep to their spot. */
  private readonly roamer: boolean;
  private readonly stepper: OutdoorGridStepper;
  private idleUntil = 0;
  private paused = false;
  private outdoorsVisible = true;
  private waitingForIdle = true;

  constructor(scene: Phaser.Scene, opts: TownResidentOpts) {
    this.recipeId = opts.recipeId;
    this.roamer =
      [...opts.recipeId].reduce((n, c) => n + c.charCodeAt(0), 0) % 3 === 0;
    const routine = routineForRecipe(opts.recipeId);
    this.jobId = routine?.jobId ?? null;
    this.dayAnchorId = opts.dayAnchorId ?? routine?.dayAnchorId ?? "saloon";
    this.hangoutId =
      opts.hangoutId ?? routine?.hangoutId ?? this.dayAnchorId;
    this.wanderRadius =
      opts.wanderRadius ?? routine?.outdoorWanderRadius ?? 3;
    const textureKey = opts.textureKey ?? routine?.textureKey ?? "npc-builder";
    const tint = opts.tint ?? routine?.tint;

    const start =
      this.pickOutdoorStart() ??
      this.pickWalkableNearAnchor() ?? { gx: 5, gy: 5 };
    const x = (start.gx + 0.5) * TILE;
    const y = (start.gy + 0.5) * TILE;

    this.sprite = scene.add
      .image(x, y, textureKey)
      .setDisplaySize(40, 52)
      .setDepth(6);
    if (tint != null) this.sprite.setTint(tint);
    attachWalkAnim(scene, this.sprite, textureKey);

    this.stepper = new OutdoorGridStepper(start.gx, start.gy);
    registerTownActor(this.sprite, "npc");
    this.idleUntil = scene.time.now + 400;
    this.waitingForIdle = true;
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

    this.stepper.ensureWalkableStand(this.sprite);

    if (!this.waitingForIdle) {
      const result = this.stepper.step(this.sprite, delta, WALK_SPEED);
      if (result === "moving") return;
      if (result === "blocked") {
        this.waitingForIdle = true;
        this.idleUntil = time + BLOCKED_RETRY_MS;
        return;
      }
      this.waitingForIdle = true;
      const atWork = this.isWorkTile(this.stepper.goalGx, this.stepper.goalGy);
      const nearAnchor = this.isNearAnchorYard(
        this.stepper.goalGx,
        this.stepper.goalGy,
      );
      const idleMin = atWork
        ? WORK_IDLE_MS_MIN
        : nearAnchor
          ? NEAR_ANCHOR_IDLE_MS_MIN
          : IDLE_MS_MIN;
      const idleMax = atWork
        ? WORK_IDLE_MS_MAX
        : nearAnchor
          ? NEAR_ANCHOR_IDLE_MS_MAX
          : IDLE_MS_MAX;
      this.idleUntil = time + idleMin + Math.random() * (idleMax - idleMin);
      return;
    }

    if (time < this.idleUntil) return;

    for (let attempt = 0; attempt < 6; attempt++) {
      const next = this.pickNextTile();
      if (!next) break;
      if (next.gx === this.gx && next.gy === this.gy) continue;
      if (this.stepper.setGoal(this.sprite, next)) {
        this.waitingForIdle = false;
        return;
      }
    }
    this.idleUntil = time + (this.roamsNow() ? BLOCKED_RETRY_MS : WORK_IDLE_MS_MIN);
  }

  private applyOutdoorVisibility(): void {
    // Job table decides outdoors vs indoors; hangout/day anchor must exist.
    const hasSite = this.hasDayAnchor() || this.hasHangout();
    if (!hasSite) {
      this.outdoorsVisible = false;
      this.sprite.setVisible(false);
      return;
    }
    // Night + campfire: sleepers drawn at the fire ring (TownScene) — hide yard wander
    if (getTownPeriod() === "night" && GameState.hasCampfire()) {
      this.outdoorsVisible = false;
      this.sprite.setVisible(false);
      return;
    }
    const outdoors = this.jobId
      ? jobIsOutdoors(this.jobId)
      : // Fallback Mae-parity if an unknown recipe somehow settles
        getTownPeriod() === "day" || !this.hasHangout();
    this.outdoorsVisible = outdoors;
    this.sprite.setVisible(this.outdoorsVisible);
  }

  private hasHangout(): boolean {
    const p = this.getHangout();
    return !!p && (p.phase ?? "complete") === "complete";
  }

  private hasDayAnchor(): boolean {
    const p = this.getDayAnchor();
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
    const { w, h } = GameState.footprintFor(anchor.buildingId, anchor.rotation);
    // Porch / work stand follows rotated door (shared with WES-89 isWorkTile)
    const pool = preferDoorPorchTiles(
      yard,
      anchor.gx,
      anchor.gy,
      w,
      h,
      anchor.rotation,
    );
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  /** Only roamers wander, and only by day; everyone else stays at their spot. */
  private roamsNow(): boolean {
    return this.roamer && getTownPeriod() === "day";
  }

  private pickNextTile(): { gx: number; gy: number } | null {
    if (!this.roamsNow()) {
      const spot = this.pickWorkTile();
      return spot && (spot.gx !== this.gx || spot.gy !== this.gy) ? spot : null;
    }
    // Prefer door-side work tiles so Day reads as "on the job" (forge / porch / post)
    if (Math.random() < 0.55) {
      const work = this.pickWorkTile();
      if (work && (work.gx !== this.gx || work.gy !== this.gy)) {
        return work;
      }
    }
    const yard = this.outdoorTilesNearAnchor(this.wanderRadius).filter(
      (c) => !isTownTileCrowded(c, this.sprite),
    );
    if (yard.length === 0) return this.pickWalkableNearAnchor();
    const others = yard.filter(
      (c) => c.gx !== this.gx || c.gy !== this.gy,
    );
    const pool = others.length > 0 ? others : yard;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  /** Door-face outdoor work beat — follows building rotation (WES-88). */
  private pickWorkTile(): { gx: number; gy: number } | null {
    const anchor = this.getDayAnchor();
    if (!anchor) return null;
    const { w, h } = GameState.footprintFor(anchor.buildingId, anchor.rotation);
    const yard = this.outdoorTilesNearAnchor(
      Math.max(1, Math.min(2, this.wanderRadius)),
    ).filter((c) => !isTownTileCrowded(c, this.sprite));
    const pool = preferDoorPorchTiles(
      yard,
      anchor.gx,
      anchor.gy,
      w,
      h,
      anchor.rotation,
    );
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  private isNearAnchorYard(gx: number, gy: number): boolean {
    const nearR = Math.max(1, Math.min(2, this.wanderRadius));
    return this.outdoorTilesNearAnchor(nearR).some(
      (t) => t.gx === gx && t.gy === gy,
    );
  }

  private isWorkTile(gx: number, gy: number): boolean {
    // Door porch band follows rotated entrance (not hard-coded south)
    const anchor = this.getDayAnchor();
    if (!anchor) return false;
    const { w, h } = GameState.footprintFor(anchor.buildingId, anchor.rotation);
    return isDoorPorchTile(
      gx,
      gy,
      anchor.gx,
      anchor.gy,
      w,
      h,
      anchor.rotation,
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
        if (!isTownStopTile(gx, gy)) continue;
        if (this.isOnAnchorTile(gx, gy)) continue;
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
