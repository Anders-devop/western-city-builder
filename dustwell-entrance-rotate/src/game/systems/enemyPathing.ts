/**
 * Lightweight tile BFS for dungeon enemies.
 *
 * Why not moveToObject? Straight-line chase pins coyotes on walls/corners
 * when the player is around a bend (playtest B2). A short BFS on the carved
 * floor grid gives the next step around obstacles without a full A* lib.
 */

import type { Tile } from "./DungeonGenerator";

export interface TilePos {
  x: number;
  y: number;
}

const DIRS: ReadonlyArray<TilePos> = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

function inBounds(tiles: Tile[][], x: number, y: number): boolean {
  return y >= 0 && y < tiles.length && x >= 0 && x < (tiles[0]?.length ?? 0);
}

function isFloor(tiles: Tile[][], x: number, y: number): boolean {
  return inBounds(tiles, x, y) && tiles[y]![x] === 1;
}

/**
 * Next walkable tile toward `goal` from `start` (4-neighbor BFS).
 * Returns null when already on the goal tile or no path exists.
 */
export function nextStepToward(
  tiles: Tile[][],
  start: TilePos,
  goal: TilePos,
): TilePos | null {
  if (!isFloor(tiles, start.x, start.y) || !isFloor(tiles, goal.x, goal.y)) {
    return null;
  }
  if (start.x === goal.x && start.y === goal.y) return null;

  const h = tiles.length;
  const w = tiles[0]!.length;
  const key = (x: number, y: number) => y * w + x;
  const cameFrom = new Map<number, number>();
  const queue: TilePos[] = [{ x: start.x, y: start.y }];
  const seen = new Uint8Array(w * h);
  seen[key(start.x, start.y)] = 1;

  let found = false;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.x === goal.x && cur.y === goal.y) {
      found = true;
      break;
    }
    for (const d of DIRS) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (!isFloor(tiles, nx, ny)) continue;
      const nk = key(nx, ny);
      if (seen[nk]) continue;
      seen[nk] = 1;
      cameFrom.set(nk, key(cur.x, cur.y));
      queue.push({ x: nx, y: ny });
    }
  }

  if (!found) return null;

  // Walk back from goal to the step right after start
  let cursor = key(goal.x, goal.y);
  const startKey = key(start.x, start.y);
  let guard = 0;
  while (cameFrom.has(cursor) && guard++ < w * h) {
    const prev = cameFrom.get(cursor)!;
    if (prev === startKey) {
      return { x: cursor % w, y: Math.floor(cursor / w) };
    }
    cursor = prev;
  }
  return null;
}

/** Open cardinal neighbors — used when stuck and BFS has no better idea. */
export function openNeighbors(tiles: Tile[][], x: number, y: number): TilePos[] {
  const out: TilePos[] = [];
  for (const d of DIRS) {
    const nx = x + d.x;
    const ny = y + d.y;
    if (isFloor(tiles, nx, ny)) out.push({ x: nx, y: ny });
  }
  return out;
}
