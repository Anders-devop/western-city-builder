/**
 * Sagebrush Flats layout — larger map (~1.75× old 16×12) with stable node IDs
 * for slow regrowth. Sparse near the NW town portal; denser farther out.
 */

import type { MaterialId } from "./materials";

export const FORAGE_TILE = 40;
/** Was 16×12 — Anders: venture farther for still-grown nodes. */
export const FORAGE_MAP_W = 28;
export const FORAGE_MAP_H = 20;

export interface ForageNodeDef {
  /** Stable id for save / regrowth. */
  id: string;
  gx: number;
  gy: number;
  mat: MaterialId;
  /** Base amount; evening/night bonuses applied at spawn time. */
  amount: number;
}

/**
 * Fixed catalog. Near-spawn (NW) stays thin so early campfire mats exist
 * without emptying the whole flats in one walk.
 *
 * A5 soft-cap: day scrap totals **3** (campfire 1 + stash 2). Far scrap was
 * padded for the larger map and made Cave optional — trim it back so ops
 * sites / Wanted / stash taxes push the canyon. Night may bump n13 +1 (max 4).
 */
export const FORAGE_NODE_DEFS: ForageNodeDef[] = [
  // Near spawn — sparse (campfire loop)
  { id: "n00", gx: 4, gy: 3, mat: "wood", amount: 2 },
  { id: "n01", gx: 6, gy: 5, mat: "scrap", amount: 1 },
  { id: "n02", gx: 5, gy: 7, mat: "herbs", amount: 1 },
  // Mid ring
  { id: "n03", gx: 10, gy: 4, mat: "wood", amount: 3 },
  { id: "n04", gx: 9, gy: 8, mat: "hide", amount: 1 },
  { id: "n05", gx: 12, gy: 6, mat: "herbs", amount: 2 },
  { id: "n06", gx: 11, gy: 11, mat: "wood", amount: 2 },
  { id: "n07", gx: 8, gy: 14, mat: "scrap", amount: 1 },
  { id: "n08", gx: 14, gy: 9, mat: "hide", amount: 2 },
  // Far east / south — denser haul (wood/hide/herbs; scrap stays soft-capped)
  { id: "n09", gx: 18, gy: 4, mat: "wood", amount: 3 },
  { id: "n10", gx: 20, gy: 7, mat: "herbs", amount: 2 },
  { id: "n11", gx: 22, gy: 5, mat: "wood", amount: 2 },
  { id: "n12", gx: 19, gy: 12, mat: "hide", amount: 2 },
  { id: "n13", gx: 24, gy: 9, mat: "scrap", amount: 1 },
  { id: "n14", gx: 23, gy: 14, mat: "herbs", amount: 2 },
  { id: "n15", gx: 16, gy: 16, mat: "wood", amount: 3 },
  { id: "n16", gx: 21, gy: 17, mat: "hide", amount: 1 },
  { id: "n17", gx: 25, gy: 16, mat: "wood", amount: 2 },
  { id: "n18", gx: 15, gy: 3, mat: "herbs", amount: 1 },
  // Was far scrap — wood so the east still pays for the walk without funding ops
  { id: "n19", gx: 26, gy: 11, mat: "wood", amount: 2 },
];

/** Coyote dens — far east, away from NW portal. Stable ids for destroy-persist. */
export interface ForageDenDef {
  id: string;
  /** World tile coords (may be fractional for off-grid placement). */
  x: number;
  y: number;
}

export const FORAGE_DEN_SPOTS: ForageDenDef[] = [
  { id: "den0", x: 22.5, y: 8.5 },
  { id: "den1", x: 24.5, y: 15.5 },
];

/**
 * The dead rider's map (story beat 3). A story pickup, not a material: it sets
 * GameState.riderMapFound once and only appears after the beat has played.
 */
export const RIDER_MAP_SPOT = { id: "rider_map", gx: 26, gy: 2 } as const;

/** Choppable trees (need a crafted axe). Tile coords; ids stay stable for regrow. */
export interface ForageTreeDef {
  id: string;
  gx: number;
  gy: number;
}

export const FORAGE_TREE_SPOTS: ForageTreeDef[] = [
  { id: "t0", gx: 7, gy: 3 },
  { id: "t1", gx: 3, gy: 8 },
  { id: "t2", gx: 7, gy: 10 },
  { id: "t3", gx: 13, gy: 13 },
  { id: "t4", gx: 12, gy: 2 },
  { id: "t5", gx: 17, gy: 9 },
  { id: "t6", gx: 20, gy: 15 },
  { id: "t7", gx: 25, gy: 6 },
  { id: "t8", gx: 5, gy: 12 },
  { id: "t9", gx: 16, gy: 6 },
];

/** Hits to fell a tree, and the wood it gives. */
export const TREE_CHOP_HITS = 3;
export const TREE_WOOD_YIELD = 3;
