/**
 * Cave ore deposits: glinting rock the player can mine with a crafted
 * pickaxe. Placed deterministically per seed + floor so a floor always
 * shows the same deposits; they sit inside rooms, away from the entrance,
 * exit, chests and enemy spawns.
 */

import type { DungeonMap, SpawnPoint } from "../systems/DungeonGenerator";

/** Hits to break a deposit. */
export const ORE_MINE_HITS = 3;

function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ore a deposit gives: 2, plus 1 on deeper floors. */
export function oreDepositYield(floor: number): number {
  return floor >= 5 ? 3 : 2;
}

export function placeOreDeposits(
  map: DungeonMap,
  seed: number,
  floor: number,
): SpawnPoint[] {
  const rand = rng(seed * 31 + floor * 977 + 13);
  const taken = new Set<string>();
  const mark = (p: SpawnPoint | null | undefined) => {
    if (p) taken.add(`${p.x},${p.y}`);
  };
  mark(map.start);
  mark(map.exit);
  mark(map.boss);
  mark(map.mapPickup);
  map.chests.forEach(mark);
  map.enemies.forEach(mark);

  const want = Math.min(3, 1 + Math.floor(rand() * 3));
  const out: SpawnPoint[] = [];
  const rooms = [...map.rooms].sort(() => rand() - 0.5);
  for (const room of rooms) {
    if (out.length >= want) break;
    if (room.w < 4 || room.h < 4) continue;
    for (let tries = 0; tries < 8; tries++) {
      const x = room.x + 1 + Math.floor(rand() * (room.w - 2));
      const y = room.y + 1 + Math.floor(rand() * (room.h - 2));
      if (map.tiles[y]?.[x] !== 1) continue;
      if (Math.hypot(x - map.start.x, y - map.start.y) < 4) continue;
      let clash = false;
      for (const k of taken) {
        const [tx, ty] = k.split(",").map(Number);
        if (Math.abs(tx! - x) + Math.abs(ty! - y) < 2) clash = true;
      }
      if (clash) continue;
      out.push({ x, y });
      taken.add(`${x},${y}`);
      break;
    }
  }
  return out;
}
