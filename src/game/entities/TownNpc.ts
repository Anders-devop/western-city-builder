/**
 * Foreman Mae — outdoor wanderer by day; out of sight evenings/nights.
 * At night she sleeps by the campfire (TownScene draws her as a sleeper there).
 * Schedule matches NPC_JOB_ROUTINES.mae (WES-89) — keep Day out / Eve+Night hidden.
 * Talk range uses her live outdoor tile (Chebyshev ≤ 1).
 * Outdoor move: tile-to-tile via shared town walkability (WES-129) — no footprint clip.
 * No permanent name tag — floating A marks talk when nearby.
 */

import { attachWalkAnim } from "../art/jrpgArt";
import Phaser from "phaser";
import {
  footprintTiles,
  mapH,
  mapW,
  TILE,
} from "../data/townGrid";
import { preferDoorPorchTiles } from "../data/doorFacing";
import { GameState, type PlacedBuilding } from "../GameState";
import {
  isTownTileCrowded,
  OutdoorGridStepper,
  registerTownActor,
} from "../systems/outdoorGridStep";
import { isTownStopTile } from "../systems/townWalkability";
import { getTownPeriod, maeIsIndoors } from "../systems/townTime";

const WALK_SPEED = 42;
/** Pause between plaza / yard steps */
const IDLE_MS_MIN = 900;
const IDLE_MS_MAX = 2200;
/** Slightly longer linger near the hut door during daytime */
const NEAR_HUT_IDLE_MS_MIN = 1600;
const NEAR_HUT_IDLE_MS_MAX = 3200;
/** Brief pause when a path is blocked mid-wander (repick). */
const BLOCKED_RETRY_MS = 500;

export class TownNpc {
  readonly sprite: Phaser.GameObjects.Image;
  private readonly stepper: OutdoorGridStepper;
  private idleUntil = 0;
  private paused = false;
  private introHidden = false;
  private outdoorsVisible = true;
  private waitingForIdle = true;
  private readonly scene: Phaser.Scene;
  /** Warm lamp light on her hut while she is inside (evening and night). */
  private hutGlow: Phaser.GameObjects.Arc | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const start =
      this.pickOutdoorStart() ??
      this.pickWalkableNearCenter() ?? { gx: 5, gy: 5 };
    const x = (start.gx + 0.5) * TILE;
    const y = (start.gy + 0.5) * TILE;

    this.sprite = scene.add
      .image(x, y, "npc-builder")
      .setDisplaySize(40, 52)
      .setDepth(6);
    attachWalkAnim(scene, this.sprite, "npc-builder");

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

  /** True when Mae should appear in the outdoor town (daytime, or no hut). */
  isOutdoorsVisible(): boolean {
    return this.outdoorsVisible;
  }

  /** Opening cutscene: keep her off-screen until she walks in. */
  setIntroHidden(hidden: boolean): void {
    this.introHidden = hidden;
    this.applyOutdoorVisibility();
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
      // arrived
      this.waitingForIdle = true;
      const nearHut = this.isNearHutYard(
        this.stepper.goalGx,
        this.stepper.goalGy,
      );
      const idleMin = nearHut ? NEAR_HUT_IDLE_MS_MIN : IDLE_MS_MIN;
      const idleMax = nearHut ? NEAR_HUT_IDLE_MS_MAX : IDLE_MS_MAX;
      this.idleUntil = time + idleMin + Math.random() * (idleMax - idleMin);
      return;
    }

    if (time < this.idleUntil) return;

    // Try a few goals so a newly blocked lot doesn't stall Mae
    for (let attempt = 0; attempt < 6; attempt++) {
      const next = this.pickNextTile();
      if (!next) break;
      if (next.gx === this.gx && next.gy === this.gy) continue;
      if (this.stepper.setGoal(this.sprite, next)) {
        this.waitingForIdle = false;
        return;
      }
    }
    this.idleUntil = time + BLOCKED_RETRY_MS;
  }

  private applyOutdoorVisibility(): void {
    const indoors = maeIsIndoors(this.hasHut());
    // Without a house she sleeps by the campfire at night; that sleeper is drawn by TownScene.
    const sleepingAtFire = !this.hasHut() && getTownPeriod() === "night";
    this.outdoorsVisible = !indoors && !sleepingAtFire;
    this.sprite.setVisible(this.outdoorsVisible && !this.introHidden);
    this.updateHutGlow(indoors);
  }

  /** Subtle cue that she is home: a faint pulsing lamp glow at her hut. */
  private updateHutGlow(on: boolean): void {
    if (!on) {
      this.hutGlow?.setVisible(false);
      return;
    }
    const hut = this.getHutPlacement();
    if (!hut) return;
    if (!this.hutGlow) {
      this.hutGlow = this.scene.add
        .circle((hut.gx + 0.5) * TILE, (hut.gy + 0.5) * TILE, 18, 0xffc978, 0.2)
        .setDepth(5);
      this.scene.tweens.add({
        targets: this.hutGlow,
        alpha: { from: 0.1, to: 0.3 },
        duration: 1400,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }
    this.hutGlow.setVisible(true);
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

  /** Daytime start: outdoor tile by the hut door (follows rotation), else plaza. */
  private pickOutdoorStart(): { gx: number; gy: number } | null {
    const hut = this.getHutPlacement();
    if (!hut) return null;
    const yard = this.outdoorTilesNearHut(2);
    if (yard.length === 0) return null;
    const { w, h } = GameState.footprintFor(hut.buildingId, hut.rotation);
    const pool = preferDoorPorchTiles(
      yard,
      hut.gx,
      hut.gy,
      w,
      h,
      hut.rotation,
    );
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
        (c) => c.gx !== this.gx || c.gy !== this.gy,
      );
      const pool = others.length > 0 ? others : yard;
      return pool[Math.floor(Math.random() * pool.length)] ?? null;
    }

    const candidates = this.walkableCenterTiles();
    if (candidates.length === 0) return null;
    const others = candidates.filter(
      (c) => c.gx !== this.gx || c.gy !== this.gy,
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
        if (!isTownStopTile(gx, gy) || isTownTileCrowded({ gx, gy }, this.sprite)) continue;
        if (this.isOnHutTile(gx, gy)) continue;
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
    for (let gy = 3; gy <= mapH() - 4; gy++) {
      for (let gx = 3; gx <= mapW() - 4; gx++) {
        if (!isTownStopTile(gx, gy) || isTownTileCrowded({ gx, gy }, this.sprite)) continue;
        out.push({ gx, gy });
      }
    }
    return out;
  }
}
