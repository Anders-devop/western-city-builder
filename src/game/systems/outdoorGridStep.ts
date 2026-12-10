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
  visible?: boolean;
  active?: boolean;
  setPosition(x: number, y: number): unknown;
  setFlipX(value: boolean): unknown;
}

/**
 * Town actors: the player and every NPC / builder. Steppers avoid tiles that
 * another actor stands on or has claimed as its goal, and keep one tile clear
 * around the player, so NPCs never walk into you or each other.
 */
const townActors = new Map<GridStepSprite, "player" | "npc">();
/** Goal tile each moving stepper has claimed. */
const claimedGoals = new Map<GridStepSprite, PathTile>();

export function registerTownActor(
  sprite: GridStepSprite,
  kind: "player" | "npc",
): void {
  townActors.set(sprite, kind);
}

function liveActor(s: GridStepSprite): boolean {
  return s.active !== false && s.visible !== false;
}

/**
 * True when `tile` is taken for `self`: another live NPC stands there or has
 * claimed it, or the player is on it or beside it.
 */
export function isTownTileTaken(tile: PathTile, self?: GridStepSprite): boolean {
  for (const [s, kind] of townActors) {
    if (s.active === false) {
      townActors.delete(s);
      claimedGoals.delete(s);
      continue;
    }
    if (s === self || !liveActor(s)) continue;
    const gx = Math.floor(s.x / TILE);
    const gy = Math.floor(s.y / TILE);
    if (kind === "player") {
      if (Math.max(Math.abs(gx - tile.gx), Math.abs(gy - tile.gy)) <= 1) {
        return true;
      }
    } else if (gx === tile.gx && gy === tile.gy) {
      return true;
    }
  }
  for (const [s, goal] of claimedGoals) {
    if (s === self || !liveActor(s)) continue;
    if (goal.gx === tile.gx && goal.gy === tile.gy) return true;
  }
  return false;
}

/**
 * True when another townsperson stands on or right beside this tile. Idle
 * targets skip these so people spread out instead of clumping.
 */
export function isTownTileCrowded(tile: PathTile, self?: GridStepSprite): boolean {
  for (const [s, kind] of townActors) {
    if (kind !== "npc" || s === self || !liveActor(s)) continue;
    const gx = Math.floor(s.x / TILE);
    const gy = Math.floor(s.y / TILE);
    if (Math.max(Math.abs(gx - tile.gx), Math.abs(gy - tile.gy)) <= 2) return true;
  }
  for (const [s, goal] of claimedGoals) {
    if (s === self || !liveActor(s) || townActors.get(s) !== "npc") continue;
    if (Math.max(Math.abs(goal.gx - tile.gx), Math.abs(goal.gy - tile.gy)) <= 2) {
      return true;
    }
  }
  return false;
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
    if (isTownTileTaken(goal, sprite)) return false;
    this.ensureWalkableStand(sprite);
    const start = this.tileOf(sprite);
    if (start.gx === goal.gx && start.gy === goal.gy) {
      this.targetGx = goal.gx;
      this.targetGy = goal.gy;
      this.path = [];
      this.pathIndex = 0;
      sprite.setPosition((goal.gx + 0.5) * TILE, (goal.gy + 0.5) * TILE);
      claimedGoals.delete(sprite);
      return true;
    }
    const path = findOutdoorTownPath(start, goal);
    if (!path || path.length < 2) return false;
    this.path = path;
    this.pathIndex = 1;
    this.targetGx = goal.gx;
    this.targetGy = goal.gy;
    claimedGoals.set(sprite, { gx: goal.gx, gy: goal.gy });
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
    const result = this.stepInner(sprite, delta, walkSpeed);
    if (result !== "moving") claimedGoals.delete(sprite);
    return result;
  }

  private stepInner(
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
      // Someone moved onto the next tile (or beside the player): wait and repick
      if (dist > 2 && isTownTileTaken(wp, sprite)) {
        this.path = [];
        this.pathIndex = 0;
        return "blocked";
      }
      if (dist > 2) {
        const step = (walkSpeed * delta) / 1000;
        const nx = dx / dist;
        const ny = dy / dist;
        sprite.x += nx * Math.min(step, dist);
        sprite.y += ny * Math.min(step, dist);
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
