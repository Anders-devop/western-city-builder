/**
 * Shared outdoor town walkability (WES-129).
 *
 * Same blocked truth as the player’s wall colliders:
 * border fence + building footprints. Campfire is a walkable rest pad.
 * Roads stay walkable shortcuts. Used by outdoor NPC grid-step movers so
 * they never lerp through a footprint the player can’t enter.
 */

import { GameState } from "../GameState";
import {
  inBounds,
  isBorder,
  isReservedTownProp,
  rectsOverlap,
} from "../data/townGrid";
import {
  buildTownWalkGrid,
  findTownPath,
  type PathTile,
  type TownPathingPlacement,
  type TownPathingRoad,
} from "./townPathing";

export type { PathTile };

/**
 * True when the player can stand on this tile outdoors
 * (matches TownScene wall colliders — not reserved props).
 */
export function isTownWalkableTile(gx: number, gy: number): boolean {
  if (!inBounds(gx, gy)) return false;
  if (isBorder(gx, gy)) return false;
  for (const p of GameState.data.placements) {
    // Campfire is solid like any other building (player and NPCs go around it)
    const fp = GameState.footprintFor(p.buildingId, p.rotation);
    if (rectsOverlap(gx, gy, 1, 1, p.gx, p.gy, fp.w, fp.h)) return false;
  }
  if (GameState.blockingSceneryTiles().some((r) => r.gx === gx && r.gy === gy)) {
    return false;
  }
  return true;
}

/** A built road tile. Townsfolk may walk over roads but never stop on them. */
export function isTownRoadTile(gx: number, gy: number): boolean {
  return GameState.data.roads.some((r) => r.gx === gx && r.gy === gy);
}

/** Where a townsperson may stop and idle: a wander tile that is not a road. */
export function isTownStopTile(gx: number, gy: number): boolean {
  return isTownWanderTile(gx, gy) && !isTownRoadTile(gx, gy);
}

/**
 * Wander / porch targets: walkable + keep Forest/Cave/Wanted clear
 * (NPCs don’t idle on portal props — same as prior Mae/resident pickers).
 */
export function isTownWanderTile(gx: number, gy: number): boolean {
  return isTownWalkableTile(gx, gy) && !isReservedTownProp(gx, gy);
}

/** Snapshot placements for the shared pathing grid. */
export function townPathingPlacements(): TownPathingPlacement[] {
  return GameState.data.placements.map((p) => {
    const { w, h } = GameState.footprintFor(p.buildingId, p.rotation);
    return {
      id: p.id,
      buildingId: p.buildingId,
      gx: p.gx,
      gy: p.gy,
      rotation: p.rotation,
      phase: p.phase,
      w,
      h,
    };
  });
}

export function townPathingRoads(): TownPathingRoad[] {
  return GameState.data.roads.map((r) => ({
    gx: r.gx,
    gy: r.gy,
    roadId: r.roadId,
  }));
}

/**
 * Road-prefer path between tiles, or null if blocked / unreachable.
 * Uses the same building+border blocked map as caravan arrival.
 */
export function findOutdoorTownPath(
  start: PathTile,
  goal: PathTile,
): PathTile[] | null {
  if (!isTownWalkableTile(start.gx, start.gy)) return null;
  if (!isTownWalkableTile(goal.gx, goal.gy)) return null;
  // Player-matching walls only (borders + buildings). Wander pickers still
  // avoid reserved props via isTownWanderTile; paths may skirt past gates.
  const grid = buildTownWalkGrid(townPathingPlacements(), townPathingRoads(), {
    blockReserved: false,
  });
  return findTownPath(
    grid.blocked,
    grid.road,
    grid.hasAnyRoad,
    start,
    goal,
  );
}

/**
 * Nearest walkable outdoor tile (spiral). Used when a start/stand lands
 * inside a footprint after a building appears.
 */
export function nearestTownWalkableTile(
  gx: number,
  gy: number,
  maxRadius = 8,
): PathTile | null {
  if (isTownWanderTile(gx, gy)) return { gx, gy };
  for (let r = 1; r <= maxRadius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = gx + dx;
        const ny = gy + dy;
        if (isTownWanderTile(nx, ny)) return { gx: nx, gy: ny };
      }
    }
  }
  // Fall back to any walkable (incl. reserved) if yard is packed
  if (isTownWalkableTile(gx, gy)) return { gx, gy };
  for (let r = 1; r <= maxRadius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = gx + dx;
        const ny = gy + dy;
        if (isTownWalkableTile(nx, ny)) return { gx: nx, gy: ny };
      }
    }
  }
  return null;
}
