/**
 * Shared Dustwell grid constants + occupancy helpers.
 * TownScene and BuildScene both snap to this same map.
 */

export const TILE = 52;
export const MAP_W = 11;
export const MAP_H = 11;

/** Border fence tiles — never buildable */
export function isBorder(gx: number, gy: number): boolean {
  return gx <= 0 || gy <= 0 || gx >= MAP_W - 1 || gy >= MAP_H - 1;
}

/** Forest + Cave icon gates that must stay clear (Mae wanders; no fixed stand). */
export const RESERVED_PORTALS: ReadonlyArray<{ gx: number; gy: number }> = [
  { gx: 2, gy: 9 }, // Forest
  { gx: 5, gy: 9 }, // Cave
];

/**
 * D6 Wanted scrap board — fixed town prop near the Cave gate.
 * Keep buildable footprints off this tile.
 */
export const WANTED_BOARD_TILE = { gx: 7, gy: 8 } as const;

/**
 * D9 fishing creek — water strip on the east border (never buildable).
 * Stand on the column beside it (gx = MAP_W - 2) within the row range and tap the marker.
 */
export const FISHING_CREEK = { gx: MAP_W - 1, gyMin: 4, gyMax: 6 } as const;

export function isNearFishingCreek(gx: number, gy: number): boolean {
  return (
    gx >= FISHING_CREEK.gx - 1 &&
    gy >= FISHING_CREEK.gyMin - 1 &&
    gy <= FISHING_CREEK.gyMax + 1
  );
}

export function isReservedPortal(gx: number, gy: number): boolean {
  return RESERVED_PORTALS.some((p) => p.gx === gx && p.gy === gy);
}

export function isReservedWantedBoard(gx: number, gy: number): boolean {
  return gx === WANTED_BOARD_TILE.gx && gy === WANTED_BOARD_TILE.gy;
}

/** Gates + Wanted board — never build / wander-block these tiles. */
export function isReservedTownProp(gx: number, gy: number): boolean {
  return isReservedPortal(gx, gy) || isReservedWantedBoard(gx, gy);
}

export function inBounds(gx: number, gy: number): boolean {
  return gx >= 0 && gy >= 0 && gx < MAP_W && gy < MAP_H;
}

/** Every tile a w×h footprint covers when its top-left is (gx, gy). */
export function footprintTiles(
  gx: number,
  gy: number,
  w: number,
  h: number,
): Array<{ gx: number; gy: number }> {
  const tiles: Array<{ gx: number; gy: number }> = [];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      tiles.push({ gx: gx + dx, gy: gy + dy });
    }
  }
  return tiles;
}

export function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}
