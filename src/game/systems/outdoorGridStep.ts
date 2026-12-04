/**
 * Tile-to-tile outdoor mover (WES-129 option B).
 *
 * Lerps only between orthogonal path neighbors from findOutdoorTownPath —
 * never a straight cut across a building footprint corner.
 * If the next waypoint or remaining goal becomes blocked, clears the path
 * so the caller can repick (don’t tunnel).
 */

import { TILE } from "../data/townGrid";
import {
  findOutdoorTownPath,
  isTownWalkableTile,
  nearestTownWalkableTile,
  type PathTile,
} from "./townWalkability";

export interface GridStepSprite {
  x: number;
  y: number;
  setPosition(x: number, y: number): unknown;
  setFlipX(value: boolean): unknown;
}

export class OutdoorGridStepper {
  private path: PathTile[] = [];
  private pathIndex = 0;
  private targetGx: number;
  private targetGy: number;

  constructor(startGx: number, startGy: number) {
    this.targetGx = startGx;
    this.targetGy = startGy;
  }

  get goalGx(): number {
    return this.targetGx;
  }

  get goalGy(): number {
    return this.targetGy;
  }

  /** Current tile under the sprite (floor). */
  tileOf(sprite: GridStepSprite): PathTile {
    return {
      gx: Math.floor(sprite.x / TILE),
      gy: Math.floor(sprite.y / TILE),
    };
  }

  /** Snap onto a walkable tile if somehow inside a footprint. */
  ensureWalkableStand(sprite: GridStepSprite): void {
    const cur = this.tileOf(sprite);
    if (isTownWalkableTile(cur.gx, cur.gy)) return;
    const safe = nearestTownWalkableTile(cur.gx, cur.gy);
    if (!safe) return;
    sprite.setPosition((safe.gx + 0.5) * TILE, (safe.gy + 0.5) * TILE);
    this.targetGx = safe.gx;
    this.targetGy = safe.gy;
    this.path = [];
    this.pathIndex = 0;
  }

  /** True while still walking toward the next path waypoint. */
  isMoving(sprite: GridStepSprite): boolean {
    if (this.path.length === 0) {
      const tx = (this.targetGx + 0.5) * TILE;
      const ty = (this.targetGy + 0.5) * TILE;
      return Math.hypot(tx - sprite.x, ty - sprite.y) > 2;
    }
    return this.pathIndex < this.path.length;
  }

  /**
   * Begin a path to `goal`. Returns false if unreachable / blocked —
   * caller should idle and pick another tile (don’t tunnel).
   */
  setGoal(sprite: GridStepSprite, goal: PathTile): boolean {
    if (!isTownWalkableTile(goal.gx, goal.gy)) return false;
    this.ensureWalkableStand(sprite);
    const start = this.tileOf(sprite);
    if (start.gx === goal.gx && start.gy === goal.gy) {
      this.targetGx = goal.gx;
      this.targetGy = goal.gy;
      this.path = [];
      this.pathIndex = 0;
      sprite.setPosition((goal.gx + 0.5) * TILE, (goal.gy + 0.5) * TILE);
      return true;
    }
    const path = findOutdoorTownPath(start, goal);
    if (!path || path.length < 2) return false;
    this.path = path;
    this.pathIndex = 1;
    this.targetGx = goal.gx;
    this.targetGy = goal.gy;
    return true;
  }

  /**
   * Advance along the path. Returns:
   * - "blocked" — clear & repick (don’t tunnel)
   * - "moving" — still walking
   * - "arrived" — reached goal tile
   */
  step(
    sprite: GridStepSprite,
    delta: number,
    walkSpeed: number,
  ): "blocked" | "moving" | "arrived" {
    this.ensureWalkableStand(sprite);

    // Mid-path: goal or next cell blocked → abort (building appeared / moved)
    if (!isTownWalkableTile(this.targetGx, this.targetGy)) {
      this.path = [];
      this.pathIndex = 0;
      return "blocked";
    }

    if (this.path.length === 0) {
      const tx = (this.targetGx + 0.5) * TILE;
      const ty = (this.targetGy + 0.5) * TILE;
      if (Math.hypot(tx - sprite.x, ty - sprite.y) <= 2) {
        sprite.setPosition(tx, ty);
        return "arrived";
      }
      // No path but not on goal — repath once
      if (!this.setGoal(sprite, { gx: this.targetGx, gy: this.targetGy })) {
        return "blocked";
      }
    }

    while (this.pathIndex < this.path.length) {
      const wp = this.path[this.pathIndex]!;
      if (!isTownWalkableTile(wp.gx, wp.gy)) {
        this.path = [];
        this.pathIndex = 0;
        return "blocked";
      }
      const tx = (wp.gx + 0.5) * TILE;
      const ty = (wp.gy + 0.5) * TILE;
      const dx = tx - sprite.x;
      const dy = ty - sprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        const step = (walkSpeed * delta) / 1000;
        const nx = dx / dist;
        const ny = dy / dist;
        sprite.x += nx * Math.min(step, dist);
        sprite.y += ny * Math.min(step, dist);
        if (nx < -0.05) sprite.setFlipX(true);
        else if (nx > 0.05) sprite.setFlipX(false);
        return "moving";
      }
      sprite.setPosition(tx, ty);
      this.pathIndex += 1;
    }

    this.path = [];
    this.pathIndex = 0;
    sprite.setPosition(
      (this.targetGx + 0.5) * TILE,
      (this.targetGy + 0.5) * TILE,
    );
    return "arrived";
  }
}
