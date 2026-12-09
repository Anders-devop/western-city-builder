/**
 * Town walkability + road-prefer pathing for WES-108 caravan arrival.
 *
 * Walkable dirt / roads; blocked by building footprints (sites, scaffolds,
 * finished landmarks). Caravan + NPC agents never path through buildings.
 * When any player roads exist, BFS prefers road cells; incomplete graphs
 * fall back to dirt around buildings.
 */

import type { DoorSide } from "../data/doorFacing";
import { doorSideForRotation } from "../data/doorFacing";
import { isBlockingScenery, isSceneryId } from "../data/buildings";
import {
  mapH,
  mapW,
  TILE,
  footprintTiles,
  inBounds,
  isBorder,
  isReservedTownProp,
} from "../data/townGrid";
import type { Rotation } from "../data/buildings";

export interface PathTile {
  gx: number;
  gy: number;
}

export interface TownPathingPlacement {
  id: number;
  buildingId: string;
  gx: number;
  gy: number;
  rotation?: Rotation;
  phase?: string;
  /** Footprint after rotation. */
  w: number;
  h: number;
}

export interface TownPathingRoad {
  gx: number;
  gy: number;
  /** Set for placed pieces; scenery ids block or are ignored instead of acting as road. */
  roadId?: string;
}

/** Dirt cost vs road cost — roads win when present. */
const COST_DIRT = 5;
const COST_ROAD = 1;

/**
 * Build a walkability + road cost grid.
 * `allowPlacementId` — target site tiles are walkable (goal / park on lot).
 * `blockReserved` — default true (caravan avoids Forest/Cave/Wanted).
 * Set false for player-matching NPC walks (WES-129): portals aren’t wall bodies.
 */
export function buildTownWalkGrid(
  placements: readonly TownPathingPlacement[],
  roads: readonly TownPathingRoad[],
  opts?: { allowPlacementId?: number; blockReserved?: boolean },
): {
  blocked: boolean[][];
  road: boolean[][];
  hasAnyRoad: boolean;
} {
  const blockReserved = opts?.blockReserved !== false;
  const blocked = Array.from({ length: mapH() }, () =>
    Array.from({ length: mapW() }, () => false),
  );
  const road = Array.from({ length: mapH() }, () =>
    Array.from({ length: mapW() }, () => false),
  );

  for (let gy = 0; gy < mapH(); gy++) {
    for (let gx = 0; gx < mapW(); gx++) {
      if (isBorder(gx, gy) || (blockReserved && isReservedTownProp(gx, gy))) {
        blocked[gy]![gx] = true;
      }
    }
  }

  for (const p of placements) {
    if (opts?.allowPlacementId != null && p.id === opts.allowPlacementId) {
      continue; // target site is parkable
    }
    // Campfire is walkable rest pad — do not block
    if (p.buildingId === "campfire") continue;
    for (const t of footprintTiles(p.gx, p.gy, p.w, p.h)) {
      if (inBounds(t.gx, t.gy)) blocked[t.gy]![t.gx] = true;
    }
  }

  let hasAnyRoad = false;
  for (const r of roads) {
    if (!inBounds(r.gx, r.gy)) continue;
    if (r.roadId && isSceneryId(r.roadId)) {
      if (isBlockingScenery(r.roadId)) blocked[r.gy]![r.gx] = true;
      continue;
    }
    road[r.gy]![r.gx] = true;
    hasAnyRoad = true;
  }

  return { blocked, road, hasAnyRoad };
}

function isWalkable(blocked: boolean[][], gx: number, gy: number): boolean {
  return inBounds(gx, gy) && !blocked[gy]![gx];
}

/**
 * Dijkstra / uniform-cost BFS preferring roads when any exist.
 * Returns tile path inclusive of start→goal, or null if unreachable.
 */
export function findTownPath(
  blocked: boolean[][],
  road: boolean[][],
  hasAnyRoad: boolean,
  start: PathTile,
  goal: PathTile,
): PathTile[] | null {
  if (!isWalkable(blocked, start.gx, start.gy)) return null;
  if (!isWalkable(blocked, goal.gx, goal.gy)) return null;
  if (start.gx === goal.gx && start.gy === goal.gy) {
    return [{ gx: start.gx, gy: start.gy }];
  }

  const key = (gx: number, gy: number) => gy * mapW() + gx;
  // Plain number[] — Int32Array + Number.MAX_SAFE_INTEGER overflows to -1
  // and BFS never expands (nc < dist never true).
  const INF = 1e9;
  const dist = Array.from({ length: mapW() * mapH() }, () => INF);
  const came = Array.from({ length: mapW() * mapH() }, () => -1);
  const heap: Array<{ gx: number; gy: number; c: number }> = [];

  const push = (gx: number, gy: number, c: number) => {
    heap.push({ gx, gy, c });
  };
  const pop = (): { gx: number; gy: number; c: number } | null => {
    if (heap.length === 0) return null;
    let bestI = 0;
    for (let i = 1; i < heap.length; i++) {
      if (heap[i]!.c < heap[bestI]!.c) bestI = i;
    }
    return heap.splice(bestI, 1)[0]!;
  };

  dist[key(start.gx, start.gy)] = 0;
  push(start.gx, start.gy, 0);

  const dirs = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 },
  ];

  while (heap.length > 0) {
    const cur = pop()!;
    const ck = key(cur.gx, cur.gy);
    if (cur.c !== dist[ck]) continue;
    if (cur.gx === goal.gx && cur.gy === goal.gy) break;

    for (const d of dirs) {
      const nx = cur.gx + d.dx;
      const ny = cur.gy + d.dy;
      if (!isWalkable(blocked, nx, ny)) continue;
      const step = hasAnyRoad && road[ny]![nx] ? COST_ROAD : COST_DIRT;
      const nc = cur.c + step;
      const nk = key(nx, ny);
      if (nc < dist[nk]!) {
        dist[nk] = nc;
        came[nk] = ck;
        push(nx, ny, nc);
      }
    }
  }

  const goalKey = key(goal.gx, goal.gy);
  if (dist[goalKey]! >= INF) return null;

  const path: PathTile[] = [];
  let cursor = goalKey;
  const startKey = key(start.gx, start.gy);
  let guard = 0;
  while (cursor !== startKey && guard++ < mapW() * mapH()) {
    path.push({ gx: cursor % mapW(), gy: Math.floor(cursor / mapW()) });
    cursor = came[cursor]!;
    if (cursor < 0) return null;
  }
  path.push({ gx: start.gx, gy: start.gy });
  path.reverse();
  return path;
}

/** Tile center in world pixels. */
export function tileWorldCenter(
  gx: number,
  gy: number,
  tileSize: number = TILE,
): { x: number; y: number } {
  return {
    x: (gx + 0.5) * tileSize,
    y: (gy + 0.5) * tileSize,
  };
}

/** Path tiles → world polyline (tile centers). */
export function pathToWorldPoints(
  path: PathTile[],
  tileSize: number = TILE,
): Array<{ x: number; y: number }> {
  return path.map((t) => tileWorldCenter(t.gx, t.gy, tileSize));
}

/**
 * Prefer a park cell on the site footprint (center-ish, or any footprint tile).
 */
export function siteParkTile(
  site: TownPathingPlacement,
  _blocked?: boolean[][],
): PathTile {
  const tiles = footprintTiles(site.gx, site.gy, site.w, site.h);
  // Prefer geometric center of footprint
  const cx = site.gx + (site.w - 1) / 2;
  const cy = site.gy + (site.h - 1) / 2;
  tiles.sort(
    (a, b) =>
      Math.hypot(a.gx - cx, a.gy - cy) - Math.hypot(b.gx - cx, b.gy - cy),
  );
  for (const t of tiles) {
    if (inBounds(t.gx, t.gy)) return t;
  }
  return { gx: site.gx, gy: site.gy };
}

/**
 * Behind-building park: opposite the entrance (door face).
 * Falls back to nearest free rear-adjacent tile — never through buildings.
 */
export function behindParkTile(
  site: TownPathingPlacement,
  blocked: boolean[][],
  road?: boolean[][],
): PathTile | null {
  const side = doorSideForRotation(site.rotation ?? 0);
  // Rear is opposite the door
  const rear: DoorSide =
    side === "south"
      ? "north"
      : side === "north"
        ? "south"
        : side === "east"
          ? "west"
          : "east";

  const candidates: PathTile[] = [];
  const pushStrip = (gx: number, gy: number) => {
    // Wagons never park on a road: only roadless, free tiles qualify
    const onRoad = !!road?.[gy]?.[gx];
    if (
      inBounds(gx, gy) &&
      !blocked[gy]![gx] &&
      !onRoad &&
      !isReservedTownProp(gx, gy)
    ) {
      candidates.push({ gx, gy });
    }
  };

  if (rear === "north") {
    for (let dx = 0; dx < site.w; dx++) pushStrip(site.gx + dx, site.gy - 1);
    for (let dx = 0; dx < site.w; dx++) pushStrip(site.gx + dx, site.gy - 2);
  } else if (rear === "south") {
    for (let dx = 0; dx < site.w; dx++)
      pushStrip(site.gx + dx, site.gy + site.h);
    for (let dx = 0; dx < site.w; dx++)
      pushStrip(site.gx + dx, site.gy + site.h + 1);
  } else if (rear === "west") {
    for (let dy = 0; dy < site.h; dy++) pushStrip(site.gx - 1, site.gy + dy);
    for (let dy = 0; dy < site.h; dy++) pushStrip(site.gx - 2, site.gy + dy);
  } else {
    for (let dy = 0; dy < site.h; dy++)
      pushStrip(site.gx + site.w, site.gy + dy);
    for (let dy = 0; dy < site.h; dy++)
      pushStrip(site.gx + site.w + 1, site.gy + dy);
  }

  // Broader ring if rear strip blocked
  if (candidates.length === 0) {
    for (let gy = site.gy - 2; gy <= site.gy + site.h + 1; gy++) {
      for (let gx = site.gx - 2; gx <= site.gx + site.w + 1; gx++) {
        pushStrip(gx, gy);
      }
    }
  }

  if (candidates.length === 0) return null;
  const cx = site.gx + (site.w - 1) / 2;
  const cy = site.gy + (site.h - 1) / 2;
  candidates.sort(
    (a, b) =>
      Math.hypot(a.gx - cx, a.gy - cy) - Math.hypot(b.gx - cx, b.gy - cy),
  );
  return candidates[0]!;
}

/**
 * Map-edge entry tile facing the site (off-screen approach starts just outside).
 */
export function pickEntrySideForSite(site: TownPathingPlacement): DoorSide {
  const cx = site.gx + site.w / 2;
  const cy = site.gy + site.h / 2;
  const distN = cy;
  const distS = mapH() - 1 - cy;
  const distW = cx;
  const distE = mapW() - 1 - cx;
  const best = Math.min(distN, distS, distW, distE);
  if (best === distS) return "south";
  if (best === distN) return "north";
  if (best === distW) return "west";
  return "east";
}

/** First in-bounds walkable tile along the entry side toward the site. */
export function entryApproachTile(
  site: TownPathingPlacement,
  entrySide: DoorSide,
  blocked: boolean[][],
): PathTile {
  const cx = Math.round(site.gx + (site.w - 1) / 2);
  const cy = Math.round(site.gy + (site.h - 1) / 2);
  let gx = cx;
  let gy = cy;
  if (entrySide === "south") {
    gx = clamp(cx, 1, mapW() - 2);
    gy = mapH() - 2;
  } else if (entrySide === "north") {
    gx = clamp(cx, 1, mapW() - 2);
    gy = 1;
  } else if (entrySide === "west") {
    gx = 1;
    gy = clamp(cy, 1, mapH() - 2);
  } else {
    gx = mapW() - 2;
    gy = clamp(cy, 1, mapH() - 2);
  }
  if (isWalkable(blocked, gx, gy)) return { gx, gy };
  // Spiral search for nearest walkable
  for (let r = 1; r < mapW(); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (isWalkable(blocked, nx, ny)) return { gx: nx, gy: ny };
      }
    }
  }
  return { gx, gy };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Off-screen world start just outside the entry approach tile. */
export function caravanOffscreenWorld(
  entrySide: DoorSide,
  approach: PathTile,
  tileSize: number = TILE,
): { x: number; y: number } {
  const c = tileWorldCenter(approach.gx, approach.gy, tileSize);
  const margin = tileSize * 1.5;
  switch (entrySide) {
    case "north":
      return { x: c.x, y: -margin };
    case "south":
      return { x: c.x, y: mapH() * tileSize + margin };
    case "west":
      return { x: -margin, y: c.y };
    case "east":
      return { x: mapW() * tileSize + margin, y: c.y };
  }
}
