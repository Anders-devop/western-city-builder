/**
 * Seedable room/corridor dungeon generator.
 * Same seed + floor => same layout (good for debugging and save consistency).
 *
 * Milestone floors (3 / 5 / 7 / 9 / 11) also get a boss spawn in the exit room.
 */

import { getMilestone } from "../data/dungeonDepth";

export type Tile = 0 | 1; // 0 wall, 1 floor

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
}

export interface DungeonMap {
  width: number;
  height: number;
  tiles: Tile[][];
  rooms: Room[];
  start: SpawnPoint;
  exit: SpawnPoint;
  enemies: SpawnPoint[];
  chests: SpawnPoint[];
  /** Present on milestone floors — fight before EXIT clears */
  boss: SpawnPoint | null;
  /** A3c: one floor-map scrap per floor — unlocks full minimap only */
  mapPickup: SpawnPoint | null;
}

/** Tiny mulberry32 PRNG — deterministic from a seed */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function carveRoom(tiles: Tile[][], room: Room): void {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      tiles[y]![x] = 1;
    }
  }
}

function carveH(tiles: Tile[][], x1: number, x2: number, y: number): void {
  const a = Math.min(x1, x2);
  const b = Math.max(x1, x2);
  for (let x = a; x <= b; x++) tiles[y]![x] = 1;
}

function carveV(tiles: Tile[][], y1: number, y2: number, x: number): void {
  const a = Math.min(y1, y2);
  const b = Math.max(y1, y2);
  for (let y = a; y <= b; y++) tiles[y]![x] = 1;
}

function carveCorridor(
  tiles: Tile[][],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rand: () => number,
): void {
  if (rand() < 0.5) {
    carveH(tiles, ax, bx, ay);
    carveV(tiles, ay, by, bx);
  } else {
    carveV(tiles, ay, by, ax);
    carveH(tiles, ax, bx, by);
  }
}

export function generateDungeon(
  seed: number,
  floor: number,
  width = 28,
  height = 20,
): DungeonMap {
  const rand = mulberry32(seed + floor * 9973);
  const tiles: Tile[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 0 as Tile),
  );

  const roomCount = 5 + Math.floor(rand() * 3) + Math.min(2, Math.floor(floor / 2));
  const rooms: Room[] = [];

  for (let i = 0; i < roomCount; i++) {
    for (let tries = 0; tries < 40; tries++) {
      const w = 4 + Math.floor(rand() * 5);
      const h = 4 + Math.floor(rand() * 4);
      const x = 1 + Math.floor(rand() * (width - w - 2));
      const y = 1 + Math.floor(rand() * (height - h - 2));
      const candidate: Room = {
        x,
        y,
        w,
        h,
        cx: Math.floor(x + w / 2),
        cy: Math.floor(y + h / 2),
      };
      const overlaps = rooms.some(
        (r) =>
          candidate.x <= r.x + r.w + 1 &&
          candidate.x + candidate.w + 1 >= r.x &&
          candidate.y <= r.y + r.h + 1 &&
          candidate.y + candidate.h + 1 >= r.y,
      );
      if (!overlaps) {
        rooms.push(candidate);
        carveRoom(tiles, candidate);
        break;
      }
    }
  }

  // Guarantee at least two rooms
  if (rooms.length < 2) {
    const a: Room = { x: 2, y: 2, w: 6, h: 5, cx: 5, cy: 4 };
    const b: Room = {
      x: width - 9,
      y: height - 8,
      w: 6,
      h: 5,
      cx: width - 6,
      cy: height - 5,
    };
    rooms.push(a, b);
    carveRoom(tiles, a);
    carveRoom(tiles, b);
  }

  for (let i = 1; i < rooms.length; i++) {
    const prev = rooms[i - 1]!;
    const cur = rooms[i]!;
    carveCorridor(tiles, prev.cx, prev.cy, cur.cx, cur.cy, rand);
  }

  const startRoom = rooms[0]!;
  const exitRoom = rooms[rooms.length - 1]!;
  const start = { x: startRoom.cx, y: startRoom.cy };
  const exit = { x: exitRoom.cx, y: exitRoom.cy };

  const enemies: SpawnPoint[] = [];
  const chests: SpawnPoint[] = [];
  const milestone = getMilestone(floor);
  // Milestone floors lean a little leaner on trash mobs — the boss is the beat
  const enemyBudget = milestone
    ? 2 + Math.floor(floor / 2) + Math.floor(rand() * 2)
    : 3 + floor + Math.floor(rand() * 3);

  const farEnough = (x: number, y: number, min = 5): boolean =>
    Math.abs(x - start.x) + Math.abs(y - start.y) >= min;

  const inExitRoom = (x: number, y: number): boolean =>
    x >= exitRoom.x &&
    x < exitRoom.x + exitRoom.w &&
    y >= exitRoom.y &&
    y < exitRoom.y + exitRoom.h;

  for (let i = 1; i < rooms.length; i++) {
    const room = rooms[i]!;
    const isExit = room === exitRoom;
    // Milestone floors: exit room is boss arena only — no trash mobs stealing the claim
    if (milestone && isExit) {
      if (rand() < 0.55 || i === rooms.length - 1) {
        const cx = room.x + 1 + Math.floor(rand() * Math.max(1, room.w - 2));
        const cy = room.y + 1 + Math.floor(rand() * Math.max(1, room.h - 2));
        if (!(cx === exit.x && cy === exit.y)) {
          chests.push({ x: cx, y: cy });
        }
      }
      continue;
    }
    const innerX = room.x + 1 + Math.floor(rand() * Math.max(1, room.w - 2));
    const innerY = room.y + 1 + Math.floor(rand() * Math.max(1, room.h - 2));
    if (innerX === exit.x && innerY === exit.y) continue;
    if (enemies.length < enemyBudget && farEnough(innerX, innerY)) {
      enemies.push({ x: innerX, y: innerY });
    }
    if (rand() < 0.45 || i === rooms.length - 1) {
      const cx = room.x + 1 + Math.floor(rand() * Math.max(1, room.w - 2));
      const cy = room.y + 1 + Math.floor(rand() * Math.max(1, room.h - 2));
      if (!(cx === exit.x && cy === exit.y)) {
        chests.push({ x: cx, y: cy });
      }
    }
  }

  // Extra enemies along corridors — never on entrance; never in boss arena
  let guard = 0;
  while (enemies.length < enemyBudget && guard++ < 200) {
    const x = 1 + Math.floor(rand() * (width - 2));
    const y = 1 + Math.floor(rand() * (height - 2));
    if (tiles[y]![x] !== 1 || !farEnough(x, y, 6)) continue;
    if (milestone && inExitRoom(x, y)) continue;
    enemies.push({ x, y });
  }

  // Boss-lite: park in the exit room, offset from the EXIT tile itself
  let boss: SpawnPoint | null = null;
  if (milestone) {
    const room = exitRoom;
    const candidates: SpawnPoint[] = [];
    for (let y = room.y + 1; y < room.y + room.h - 1; y++) {
      for (let x = room.x + 1; x < room.x + room.w - 1; x++) {
        if (x === exit.x && y === exit.y) continue;
        if (tiles[y]![x] === 1) candidates.push({ x, y });
      }
    }
    if (candidates.length > 0) {
      // Prefer a tile a step away from exit so the fight reads clearly
      candidates.sort(
        (a, b) =>
          Math.abs(b.x - exit.x) +
          Math.abs(b.y - exit.y) -
          (Math.abs(a.x - exit.x) + Math.abs(a.y - exit.y)),
      );
      boss = candidates[Math.min(2, candidates.length - 1)]!;
    } else {
      boss = {
        x: Math.max(room.x + 1, exit.x - 1),
        y: Math.max(room.y + 1, exit.y - 1),
      };
    }
  }

  // Floor map scrap — mid-run room, not on start / exit / boss tile
  let mapPickup: SpawnPoint | null = null;
  const mapRoom =
    rooms.length >= 3
      ? rooms[1 + Math.floor(rand() * (rooms.length - 2))]!
      : rooms[Math.min(1, rooms.length - 1)]!;
  for (let tries = 0; tries < 30 && !mapPickup; tries++) {
    const x = mapRoom.x + 1 + Math.floor(rand() * Math.max(1, mapRoom.w - 2));
    const y = mapRoom.y + 1 + Math.floor(rand() * Math.max(1, mapRoom.h - 2));
    if (tiles[y]![x] !== 1) continue;
    if (x === start.x && y === start.y) continue;
    if (x === exit.x && y === exit.y) continue;
    if (boss && x === boss.x && y === boss.y) continue;
    mapPickup = { x, y };
  }

  return {
    width,
    height,
    tiles,
    rooms,
    start,
    exit,
    enemies,
    chests,
    boss,
    mapPickup,
  };
}
