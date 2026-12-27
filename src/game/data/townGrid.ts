/**
 * Shared Dustwell grid constants + occupancy helpers.
 * TownScene and BuildScene both snap to this same map.
 */

export const TILE = 52;
/** Largest map the town can ever grow to. */
export const MAX_MAP_W = 25;
export const MAX_MAP_H = 25;

/**
 * Land opens up with the hidden Town Rank (prosperity tier): east, then south,
 * then east, then south. Coordinates never shift, so old saves stay valid.
 */
export const LAND_STEPS: ReadonlyArray<{ w: number; h: number; opens: string }> = [
  // The start area gets three extra rows to the south (it was 13x13).
  // Every step is >= the old step at the same index, so saves keep all their land.
  { w: 13, h: 16, opens: "" },
  { w: 16, h: 16, opens: "east" },
  { w: 16, h: 19, opens: "south" },
  { w: 19, h: 19, opens: "east" },
  { w: 19, h: 22, opens: "south" },
  // Past Flourishing, extra land is bought with wood and hide (GameState.buyLandStep)
  { w: 22, h: 22, opens: "east" },
  { w: 22, h: 25, opens: "south" },
  { w: 25, h: 25, opens: "east" },
];

let landTierSource: () => number = () => 0;
/** GameState registers how to read the current land tier. */
export function setLandTierSource(fn: () => number): void {
  landTierSource = fn;
}
export function landTier(): number {
  const t = Math.floor(landTierSource());
  return Math.max(0, Math.min(LAND_STEPS.length - 1, t));
}
/** Current playable map size (includes the edge ring). */
export function mapW(): number {
  return LAND_STEPS[landTier()]!.w;
}
export function mapH(): number {
  return LAND_STEPS[landTier()]!.h;
}

/**
 * Winding stream: it starts at the north foothill ridge (gy 0) and bends down
 * the east side of town. streamXf is the smooth centreline in tile units (the
 * tile's left edge is its integer part); streamX is the tile column it covers.
 */
export function streamXf(gy: number): number {
  return 7.5 + 1.4 * Math.sin(gy * 0.75 + 0.6);
}
export function streamX(gy: number): number {
  return Math.round(streamXf(gy));
}
/** Half the painted water width, in tiles (matches drawStream in TownScene). */
const STREAM_HALF_W = 0.36;
/**
 * A water tile of the stream (never buildable, never walkable). A tile counts
 * when its square overlaps the painted channel, so walls match what you see.
 */
export function isStreamTile(gx: number, gy: number): boolean {
  if (gy < 1 || gy > mapH() - 2) return false;
  const c = streamXf(gy) + 0.5;
  return gx + 1 > c - STREAM_HALF_W && gx < c + STREAM_HALF_W;
}

/**
 * Tiles the painted arroyo or water touches, banks included. Buildings may not sit
 * here. Walking still uses isStreamTile, so the banks stay walkable.
 */
const STREAM_BANK_W = 0.56;
export function isStreamBankTile(gx: number, gy: number): boolean {
  if (gy < 1 || gy > mapH() - 2) return false;
  const c = streamXf(gy) + 0.5;
  return gx + 1 > c - STREAM_BANK_W && gx < c + STREAM_BANK_W;
}

let bridgedSource: (gx: number, gy: number) => boolean = () => false;
/** GameState registers whether a plank bridge covers a tile. */
export function setBridgedSource(fn: (gx: number, gy: number) => boolean): void {
  bridgedSource = fn;
}
export function isBridged(gx: number, gy: number): boolean {
  return bridgedSource(gx, gy);
}

/** Edge tiles and open water — never buildable, never walkable (a bridge opens a water tile) */
export function isBorder(gx: number, gy: number): boolean {
  if (isForestGateTile(gx, gy)) return false;
  return (
    gx <= 0 ||
    gy <= 0 ||
    gx >= mapW() - 1 ||
    gy >= mapH() - 1 ||
    (isStreamTile(gx, gy) && !isBridged(gx, gy))
  );
}

/**
 * The far bank's find: an old prospector's cache. It sits across the stream,
 * on land that opens with Town Rank Stirring.
 */
export const PROSPECTOR_CACHE_TILE = { gx: 13, gy: 4 } as const;

/** The hermit's camp on the far bank, a few steps from the prospector's cache. */
export const HERMIT_TILE = { gx: 14, gy: 7 } as const;

/** Forest + Cave icon gates that must stay clear (Mae wanders; no fixed stand). */
export const RESERVED_PORTALS: ReadonlyArray<{ gx: number; gy: number }> = [
  { gx: 0, gy: 5 }, // Forest: the trail leaves town on the west edge
  { gx: 5, gy: 1 }, // Cave: rocky hillside (north)
];

/** The Forest gate sits in the west fence, so the fence is open on this one tile. */
export const FOREST_GATE = RESERVED_PORTALS[0]!;
export function isForestGateTile(gx: number, gy: number): boolean {
  return gx === FOREST_GATE.gx && gy === FOREST_GATE.gy;
}

/**
 * D6 Wanted scrap board — fixed town prop near the Cave gate.
 * Keep buildable footprints off this tile.
 */
export const WANTED_BOARD_TILE = { gx: 7, gy: 8 } as const;

/**
 * D9 fishing creek — water strip on the east border (never buildable).
 * Stand on the column beside it (gx = MAP_W - 2) within the row range and tap the marker.
 */
export const FISHING_CREEK = { gx: streamX(5), gyMin: 5, gyMax: 5 } as const;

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
  return (
    isReservedPortal(gx, gy) ||
    isReservedWantedBoard(gx, gy) ||
    (gx === PROSPECTOR_CACHE_TILE.gx && gy === PROSPECTOR_CACHE_TILE.gy) ||
    (gx === HERMIT_TILE.gx && gy === HERMIT_TILE.gy)
  );
}

export function inBounds(gx: number, gy: number): boolean {
  return gx >= 0 && gy >= 0 && gx < mapW() && gy < mapH();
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
