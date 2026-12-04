/**
 * Georama building + road catalog.
 * Each piece has a tile footprint (w×h) used for snap placement + collision.
 * Rotation (0/90/180/270) swaps w↔h on 90° and 270° so rectangles can flip.
 */

import type { Inventory, MaterialId } from "./materials";

export type BuildingId =
  | "campfire"
  | "stash"
  | "well"
  | "caravan_pad"
  | "saloon"
  | "workshop"
  | "watchtower"
  | "trading_post"
  | "maes_hut"
  | "rusts_cabin"
  | "cals_cabin"
  | "veras_cabin"
  | "homestead";

export type RoadId = "road_straight" | "road_corner";

export type PlaceableId = BuildingId | RoadId;

/**
 * Clockwise degrees from the catalog's default footprint orientation.
 * Entrance / door front is south at 0° — see `doorFacing.ts` (south→west→north→east).
 */
export type Rotation = 0 | 90 | 180 | 270;

export const ROTATIONS: Rotation[] = [0, 90, 180, 270];

export function normalizeRotation(raw: unknown): Rotation {
  const n = typeof raw === "number" ? raw : 0;
  if (n === 90 || n === 180 || n === 270) return n;
  return 0;
}

export function nextRotation(r: Rotation): Rotation {
  return ((r + 90) % 360) as Rotation;
}

/** Effective tile size after rotation (90/270 swap width and height). */
export function rotatedFootprint(
  footprint: Footprint,
  rotation: Rotation,
): Footprint {
  if (rotation === 90 || rotation === 270) {
    return { w: footprint.h, h: footprint.w };
  }
  return { w: footprint.w, h: footprint.h };
}

export type BenefitId =
  | "campfireRest"
  | "stashBonus"
  | "healBonus"
  | "maxHpBonus"
  | "damageBonus"
  | "dungeonHint"
  | "tradeDiscount"
  | "foremanHome"
  | "dwellingHome"
  | "playerHome"
  | "caravanPad";

export interface Footprint {
  w: number;
  h: number;
}

export interface BuildingDef {
  id: BuildingId;
  kind: "building";
  name: string;
  /** Dusty western color for placeholder art */
  color: number;
  footprint: Footprint;
  recipe: Partial<Inventory>;
  benefit: BenefitId;
  /** Plain-language benefit for the build UI */
  benefitText: string;
  description: string;
  /** Buildings are unique (one of each); roads are not */
  unique: true;
}

export interface RoadDef {
  id: RoadId;
  kind: "road";
  name: string;
  color: number;
  footprint: Footprint;
  recipe: Partial<Inventory>;
  benefitText: string;
  description: string;
  unique: false;
  variant: "straight" | "corner";
}

export type PlaceableDef = BuildingDef | RoadDef;

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  campfire: {
    id: "campfire",
    kind: "building",
    name: "Campfire",
    color: 0xc45a28,
    footprint: { w: 1, h: 1 },
    // Cheapest first build — one Forest trip (even after Forest soft-cap)
    recipe: { wood: 2, scrap: 1 },
    benefit: "campfireRest",
    benefitText: "Sleep until Day / Evening / Night (full heal)",
    description: "First thing Dustwell needs — a fire to rest by after the trail.",
    unique: true,
  },
  stash: {
    id: "stash",
    kind: "building",
    name: "Stash Shed",
    color: 0x6b4f2a,
    footprint: { w: 1, h: 1 },
    // Second cheap build after the campfire (Forest still funds wood+scrap)
    recipe: { wood: 6, scrap: 2 },
    benefit: "stashBonus",
    benefitText: "+20 inventory capacity",
    description: "A dry shed so your haul doesn't blow away.",
    unique: true,
  },
  well: {
    id: "well",
    kind: "building",
    name: "Town Well",
    color: 0x4a6572,
    footprint: { w: 1, h: 1 },
    // Ore is canyon-only — Well is the first "you need the Cave" heal upgrade
    recipe: { wood: 5, ore: 4, herbs: 2 },
    // healBonus unused for passive return heal; rest is the built campfire
    benefit: "healBonus",
    benefitText: "Marks the watering hole",
    description: "Cool water for weary prospectors. Needs canyon ore.",
    unique: true,
  },
  /**
   * Immigrant parking — player finishes instantly (infra, not Lure C).
   * Unlock timing depends on Caravan policy A (after Campfire) / B (after first stake).
   */
  caravan_pad: {
    id: "caravan_pad",
    kind: "building",
    name: "Caravan Pad",
    color: 0x7a6a52,
    footprint: { w: 2, h: 2 },
    // Cheap trail mats — one Forest trip after Campfire
    recipe: { wood: 3, scrap: 1 },
    benefit: "caravanPad",
    benefitText: "Neighbors park the team before they build",
    description: "A dusty hitch for wagons — prepare Dustwell for arrivals.",
    unique: true,
  },
  saloon: {
    id: "saloon",
    kind: "building",
    name: "Frontier Saloon",
    color: 0x8b3a2a,
    footprint: { w: 2, h: 2 },
    // Scrap depth from Cave so Forest hide/wood alone can't finish it
    recipe: { wood: 12, hide: 4, herbs: 3, scrap: 4 },
    benefit: "maxHpBonus",
    benefitText: "+20 max HP",
    description: "Rest, stories, and a sturdier constitution.",
    unique: true,
  },
  workshop: {
    id: "workshop",
    kind: "building",
    name: "Tinker Workshop",
    color: 0x7a5c3a,
    footprint: { w: 2, h: 1 },
    // Primary post-Stash goal — ore/scrap depth push you into the Cave
    recipe: { wood: 6, ore: 8, scrap: 5 },
    benefit: "damageBonus",
    benefitText: "+4 melee damage",
    description: "Sharpen tools with canyon ore — Forest won't cut it.",
    unique: true,
  },
  watchtower: {
    id: "watchtower",
    kind: "building",
    name: "Watchtower",
    color: 0x5a4632,
    footprint: { w: 1, h: 2 },
    recipe: { wood: 10, ore: 3, hide: 2 },
    benefit: "dungeonHint",
    benefitText: "Scout EXIT ping + direction in dungeon",
    description: "Scout the canyon trails from above.",
    unique: true,
  },
  trading_post: {
    id: "trading_post",
    kind: "building",
    name: "Trading Post",
    color: 0x9a7b4a,
    footprint: { w: 2, h: 1 },
    // Relics are canyon-only (bosses / deep chests)
    recipe: { wood: 7, hide: 5, relics: 1 },
    benefit: "tradeDiscount",
    benefitText: "Cheaper rebuild recipes (−1 cheapest mat)",
    description: "Caravans want a canyon relic before they'll settle.",
    unique: true,
  },
  maes_hut: {
    id: "maes_hut",
    kind: "building",
    name: "Mae's Foreman Hut",
    color: 0x8a6a3a,
    footprint: { w: 2, h: 2 },
    // A little ore so her roof also hints at a Cave trip (still friendly)
    recipe: { wood: 8, scrap: 3, hide: 2, ore: 1 },
    benefit: "foremanHome",
    benefitText: "+5 pack capacity (Mae keeps spare crates)",
    description: "A small adobe hut so the foreman has a roof in Dustwell.",
    unique: true,
  },
  rusts_cabin: {
    id: "rusts_cabin",
    kind: "building",
    name: "Rust's Cabin",
    color: 0x6a4a2e,
    footprint: { w: 1, h: 1 },
    // Full recipe is finish-tax via Lure C; catalog plants a cheap site frame
    recipe: { wood: 6, scrap: 2, hide: 1 },
    benefit: "dwellingHome",
    benefitText: "+3 pack capacity (spare cot crates)",
    description: "A porch and a cot — the Regular's home, not the Saloon.",
    unique: true,
  },
  /** WES-100 — second dwelling; Cal only belongs after this roof finishes. */
  cals_cabin: {
    id: "cals_cabin",
    kind: "building",
    name: "Cal's Cabin",
    color: 0x5a4a32,
    footprint: { w: 1, h: 1 },
    recipe: { wood: 5, scrap: 2, hide: 1 },
    benefit: "dwellingHome",
    benefitText: "+3 pack capacity (neighbor crates)",
    description: "Another porch in Dustwell — Cal's roof, not the Saloon.",
    unique: true,
  },
  /** Third Regular dwelling — Vera only belongs after this roof finishes. */
  veras_cabin: {
    id: "veras_cabin",
    kind: "building",
    name: "Vera's Cabin",
    color: 0x4a5240,
    footprint: { w: 1, h: 1 },
    recipe: { wood: 5, scrap: 2, hide: 1 },
    benefit: "dwellingHome",
    benefitText: "+3 pack capacity (neighbor crates)",
    description: "A third porch in Dustwell — Vera's roof, not the Saloon.",
    unique: true,
  },
  /**
   * Player's own roof — Mae Build (player finishes), not a Lure C resident job.
   * Campfire stays the first rest ask; homestead bed is the indoor sleep pad.
   */
  homestead: {
    id: "homestead",
    kind: "building",
    name: "Homestead",
    color: 0x7a5530,
    footprint: { w: 2, h: 2 },
    // After Campfire+Stash — Forest-fundable, no ore gate
    recipe: { wood: 8, scrap: 2, hide: 2 },
    benefit: "playerHome",
    benefitText: "Bed: sleep until Day / Evening / Night · +4 pack",
    description: "Your own roof in Dustwell — a bed to rest when the trail's done.",
    unique: true,
  },
};
export const ROADS: Record<RoadId, RoadDef> = {
  road_straight: {
    id: "road_straight",
    kind: "road",
    name: "Straight Road",
    color: 0x6a5a48,
    footprint: { w: 1, h: 1 },
    recipe: { wood: 1 },
    benefitText: "Walkable dirt track",
    description: "Lay a straight stretch of packed earth.",
    unique: false,
    variant: "straight",
  },
  road_corner: {
    id: "road_corner",
    kind: "road",
    name: "Corner Road",
    color: 0x5e4e3c,
    footprint: { w: 1, h: 1 },
    recipe: { wood: 1, scrap: 1 },
    benefitText: "Walkable corner piece",
    description: "Bend the trail around a building.",
    unique: false,
    variant: "corner",
  },
};

export const BUILDING_LIST = Object.values(BUILDINGS);
export const ROAD_LIST = Object.values(ROADS);
export const PLACEABLE_LIST: PlaceableDef[] = [...BUILDING_LIST, ...ROAD_LIST];

export function getPlaceable(id: PlaceableId): PlaceableDef {
  if (id in BUILDINGS) return BUILDINGS[id as BuildingId];
  return ROADS[id as RoadId];
}

export function isBuildingId(id: PlaceableId): id is BuildingId {
  return id in BUILDINGS;
}

export function isRoadId(id: PlaceableId): id is RoadId {
  return id in ROADS;
}

/**
 * Apply trading-post discount: subtract N from the cheapest required material.
 * T1 = −1 · T2 = −2 (floor 1). Roads never discount.
 */
export function effectiveRecipe(
  placeable: PlaceableDef,
  hasTradeDiscount: boolean,
  discountSteps = 1,
): Partial<Inventory> {
  const recipe = { ...placeable.recipe };
  if (!hasTradeDiscount || placeable.kind === "road") return recipe;

  const keys = (Object.keys(recipe) as MaterialId[]).filter(
    (k) => (recipe[k] ?? 0) > 0,
  );
  if (keys.length === 0) return recipe;

  keys.sort((a, b) => (recipe[a] ?? 0) - (recipe[b] ?? 0));
  const cheapest = keys[0]!;
  const cut = Math.max(1, Math.floor(discountSteps));
  recipe[cheapest] = Math.max(1, (recipe[cheapest] ?? 1) - cut);
  return recipe;
}
