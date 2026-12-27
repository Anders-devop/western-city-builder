/**
 * Drag-to-draw roads: turn a finger path into road pieces.
 * Pure helpers (no Phaser / GameState) so they are easy to test.
 *
 * Corner rotation follows the in-town texture (`tile-road-corner`, rotated
 * clockwise): 0° joins West+North, 90° North+East, 180° East+South,
 * 270° South+West. Straight 0° runs East–West, 90° North–South.
 */

import type { RoadId } from "../data/buildings";
import type { Rotation } from "../data/buildings";

export interface PathTile {
  gx: number;
  gy: number;
}

export interface PlannedRoadTile extends PathTile {
  roadId: RoadId;
  rotation: Rotation;
}

const same = (a: PathTile, b: PathTile): boolean =>
  a.gx === b.gx && a.gy === b.gy;

const adjacent = (a: PathTile, b: PathTile): boolean =>
  Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy) === 1;

/** 4-connected cells from `a` (exclusive) to `b` (inclusive). */
export function lineCells(a: PathTile, b: PathTile): PathTile[] {
  const out: PathTile[] = [];
  let x = a.gx;
  let y = a.gy;
  while (x !== b.gx || y !== b.gy) {
    const dx = b.gx - x;
    const dy = b.gy - y;
    // Step along the longer axis first so diagonals become clean staircases
    if (Math.abs(dx) >= Math.abs(dy)) x += Math.sign(dx);
    else y += Math.sign(dy);
    out.push({ gx: x, gy: y });
  }
  return out;
}

/**
 * Extend a path by one adjacent cell.
 * Stepping back onto the previous cell undoes the last step; revisiting any
 * older cell is ignored (no loops). `canEnter` filters blocked cells.
 */
export function extendPath(
  path: readonly PathTile[],
  cell: PathTile,
  canEnter: (c: PathTile) => boolean,
): PathTile[] {
  const last = path[path.length - 1];
  if (!last) return canEnter(cell) ? [cell] : [];
  if (same(last, cell)) return [...path];
  if (!adjacent(last, cell)) return [...path];
  const prev = path[path.length - 2];
  if (prev && same(prev, cell)) return path.slice(0, -1);
  if (path.some((p) => same(p, cell))) return [...path];
  if (!canEnter(cell)) return [...path];
  return [...path, cell];
}

/** Feed a pointer move (possibly skipping cells) into the path. */
export function extendPathTo(
  path: readonly PathTile[],
  target: PathTile,
  canEnter: (c: PathTile) => boolean,
): PathTile[] {
  const last = path[path.length - 1];
  if (!last) return extendPath(path, target, canEnter);
  let cur = [...path];
  for (const c of lineCells(last, target)) {
    const next = extendPath(cur, c, canEnter);
    // Blocked cell: stop here so the path never jumps a wall
    if (next.length === cur.length && !same(cur[cur.length - 1]!, c)) break;
    cur = next;
  }
  return cur;
}

type Dir = "N" | "E" | "S" | "W";

function dirTo(from: PathTile, to: PathTile): Dir {
  if (to.gx > from.gx) return "E";
  if (to.gx < from.gx) return "W";
  if (to.gy > from.gy) return "S";
  return "N";
}

/** Shape + rotation for a tile joined to the given neighbour directions. */
export function roadShape(dirs: ReadonlySet<Dir>): {
  roadId: RoadId;
  rotation: Rotation;
} {
  const has = (d: Dir) => dirs.has(d);
  const horizontal = has("E") || has("W");
  const vertical = has("N") || has("S");
  if (horizontal && vertical && dirs.size === 2) {
    if (has("W") && has("N")) return { roadId: "road_corner", rotation: 0 };
    if (has("N") && has("E")) return { roadId: "road_corner", rotation: 90 };
    if (has("E") && has("S")) return { roadId: "road_corner", rotation: 180 };
    return { roadId: "road_corner", rotation: 270 };
  }
  // Straight (or end cap / junction): run along the dominant axis
  return {
    roadId: "road_straight",
    rotation: !horizontal && vertical ? 90 : 0,
  };
}

/**
 * Turn a finger path into road pieces with auto-picked shapes.
 * Roads are two tiles wide: each path tile gets a companion tile beside it
 * (south of an east-west run, east of a north-south run). Companions come
 * after the path tiles. `accept` drops a companion that can't be built on,
 * so a house beside the road never blocks the whole road.
 */
export function planRoadPath(
  path: readonly PathTile[],
  accept: (tile: PlannedRoadTile) => boolean = () => true,
): PlannedRoadTile[] {
  const main: PlannedRoadTile[] = [];
  const companions: PlannedRoadTile[] = [];
  const seen = new Set<string>();
  path.forEach((t, i) => {
    const dirs = new Set<Dir>();
    const prev = path[i - 1];
    const next = path[i + 1];
    if (prev) dirs.add(dirTo(t, prev));
    if (next) dirs.add(dirTo(t, next));
    const planned: PlannedRoadTile = { gx: t.gx, gy: t.gy, ...roadShape(dirs) };
    main.push(planned);
    seen.add(`${t.gx},${t.gy}`);
    // Run axis: east-west unless the tile only links north-south
    const eastWest = dirs.has("E") || dirs.has("W") || dirs.size === 0;
    companions.push(
      eastWest
        ? { gx: t.gx, gy: t.gy + 1, roadId: "road_straight", rotation: 0 }
        : { gx: t.gx + 1, gy: t.gy, roadId: "road_straight", rotation: 90 },
    );
  });
  const extra: PlannedRoadTile[] = [];
  for (const c of companions) {
    const k = `${c.gx},${c.gy}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (accept(c)) extra.push(c);
  }
  return [...main, ...extra];
}
