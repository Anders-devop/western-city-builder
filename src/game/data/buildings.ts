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
  | "livery_stable"
  | "trading_post"
  | "maes_hut"
  | "rusts_cabin"
  | "cals_cabin"
  | "homestead"
  | "schoolhouse"
  | "water_tower";

export type RoadId = "road_straight" | "road_corner";

/** Environment pieces: decoration only. Stored with roads, never counted as roads. */
export type SceneryId =
  | "scenery_tree"
  | "scenery_cactus"
  | "scenery_boulder"
  | "scenery_pond"
  | "scenery_flowers"
  | "scenery_grave"
  | "scenery_bell"
  | "scenery_reading_nook"
  | "scenery_bridge"
  | "scenery_supply_post";

export type PlaceableId = BuildingId | RoadId | SceneryId;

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
  | "caravanPad"
  | "horseStall"
  | "schoolHouse";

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
  /** Most buildings are unique (one of each); the Stash can be built again. */
  unique: boolean;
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

export interface SceneryDef {
  id: SceneryId;
  kind: "scenery";
  name: string;
  color: number;
  footprint: Footprint;
  recipe: Partial<Inventory>;
  benefitText: string;
  description: string;
  unique: false;
  /** Short symbol for the Build yard grid */
  glyph: string;
  /** Read when tapped in town (one short line). */
  epitaph?: string;
  /** Texture key drawn in town */
  texture: string;
  /** True = the player and townsfolk walk around it */
  blocks: boolean;
}

export type PlaceableDef = BuildingDef | RoadDef | SceneryDef;

/** The Stash grows into a Barn (2×2) when upgraded. */
export const STASH_BARN_FOOTPRINT = { w: 2, h: 2 } as const;
export const STASH_CAPACITY = 50;
/** The Barn always holds at least this many stashes (50 each). */
export const BARN_MIN_BINS = 3;
/** Longest name a player can give a stash. */
export const STASH_NAME_MAX = 16;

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
    benefitText: "Sleep until morning, evening or night (full heal)",
    description: "The first thing Dustwell needs: a fire to rest by.",
    unique: true,
  },
  livery_stable: {
    id: "livery_stable",
    kind: "building",
    name: "Livery Stable",
    color: 0x7a5a3a,
    footprint: { w: 2, h: 1 },
    recipe: { wood: 8, hide: 2 },
    benefit: "horseStall",
    benefitText: "Horses rest here once their caravan is taken apart",
    description: "A stall and trough where horses stay after the wagons come apart.",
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
    benefitText: "Store 50 materials. Build more for more room",
    description: "A dry shed for storing materials. Settlers draw building materials from it.",
    unique: false,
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
    benefitText: "The town's water source",
    description: "Cool water for tired travelers. Needs ore from the Cave.",
    unique: true,
  },
  /**
   * Water tower — free reward from Rust's water wish, not in the build list.
   * Keeps the town supplied with water at night (the well runs by day only).
   */
  water_tower: {
    id: "water_tower",
    kind: "building",
    name: "Water Tower",
    color: 0x5a7a8a,
    footprint: { w: 1, h: 1 },
    recipe: {},
    benefit: "healBonus",
    benefitText: "Water through the night",
    description: "A tall tank that keeps the town supplied after dark.",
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
    benefitText: "Builders park their wagons here before building",
    description: "A place for wagons to stop. Prepares Dustwell for new arrivals.",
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
    description: "Rest, stories and a bit more health.",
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
    description: "Craft tools with ore from the Cave. The Forest has none.",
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
    benefitText: "A scout points you toward the exit in the Cave",
    description: "Watch over the Cave trails from above.",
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
    benefitText: "Buildings cost less (−1 of the cheapest material)",
    description: "Traders want a relic from the Cave before they'll move in.",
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
    benefitText: "+5 pack space (Mae keeps spare crates)",
    description: "A small adobe hut for the foreman.",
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
    benefitText: "+3 pack space (spare crates)",
    description: "A porch and a cot. Rust's home, separate from the Saloon.",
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
    benefitText: "+3 pack space (spare crates)",
    description: "Another porch in Dustwell. Cal's home, separate from the Saloon.",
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
    benefitText: "Bed: sleep until morning, evening or night · +4 pack space",
    description: "Your own home in Dustwell, with a bed to rest in.",
    unique: true,
  },
  // Miss Hale's school. No sign: a schoolhouse is known by its bell, which
  // hangs on the roof once the bell wish is done.
  schoolhouse: {
    id: "schoolhouse",
    kind: "building",
    name: "Schoolhouse",
    color: 0xa84a3c,
    footprint: { w: 2, h: 2 },
    recipe: { wood: 10, scrap: 2 },
    benefit: "schoolHouse",
    benefitText: "Miss Hale teaches the town's children here",
    description: "A plain one-room schoolhouse with a bell on the roof.",
    unique: true,
  },
};
export const ROADS: Record<RoadId, RoadDef> = {
  road_straight: {
    id: "road_straight",
    kind: "road",
    name: "Road",
    color: 0x6a5a48,
    footprint: { w: 1, h: 1 },
    recipe: { wood: 1 },
    benefitText: "Drag across the map to draw a road",
    description: "A straight stretch of road.",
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
    benefitText: "A road corner",
    description: "Bend the road around a building.",
    unique: false,
    variant: "corner",
  },
};

const scenery = (
  def: Omit<SceneryDef, "kind" | "footprint" | "unique">,
): SceneryDef => ({
  ...def,
  kind: "scenery",
  footprint: { w: 1, h: 1 },
  unique: false,
});

export const SCENERY: Record<SceneryId, SceneryDef> = {
  scenery_tree: scenery({
    id: "scenery_tree",
    name: "Tree",
    color: 0x3f6b34,
    recipe: { wood: 2 },
    benefitText: "Shade. Blocks the way",
    description: "A sturdy tree for shade.",
    glyph: "T",
    texture: "scenery-tree",
    blocks: true,
  }),
  scenery_cactus: scenery({
    id: "scenery_cactus",
    name: "Cactus",
    color: 0x4f8a4a,
    recipe: { herbs: 1 },
    benefitText: "Desert green. Blocks the way",
    description: "A tall prickly cactus.",
    glyph: "Y",
    texture: "scenery-cactus",
    blocks: true,
  }),
  scenery_boulder: scenery({
    id: "scenery_boulder",
    name: "Boulder",
    color: 0x7d746a,
    recipe: { ore: 2 },
    benefitText: "Big rock. Blocks the way",
    description: "A big rock to walk around.",
    glyph: "O",
    texture: "scenery-boulder",
    blocks: true,
  }),
  scenery_pond: scenery({
    id: "scenery_pond",
    name: "Pond",
    color: 0x3a7ca8,
    recipe: { wood: 1, herbs: 2 },
    benefitText: "Still water. Blocks the way",
    description: "A small pond.",
    glyph: "~",
    texture: "scenery-pond",
    blocks: true,
  }),
  scenery_flowers: scenery({
    id: "scenery_flowers",
    name: "Flowers",
    color: 0xb55a8a,
    recipe: { herbs: 1 },
    benefitText: "Pretty. You can walk over it",
    description: "A patch of wildflowers.",
    glyph: "*",
    texture: "scenery-flowers",
    blocks: false,
  }),
  // June's wish chain (data/campResidents.ts): only in the Build menu once
  // she has copied her brother's map (see isSceneryLocked in GameState).
  scenery_grave: scenery({
    id: "scenery_grave",
    name: "Grave marker",
    color: 0x8a6a44,
    recipe: { wood: 2 },
    benefitText: "A quiet marker. Blocks the way",
    description: "A wooden cross and a ring of stones.",
    glyph: "+",
    texture: "scenery-grave",
    epitaph: "Wes. He drew the trail a little crooked, and he always found the way home.",
    blocks: true,
  }),
  // The schoolteacher's wish (data/campResidents.ts, data/wants.ts). Locked
  // until she has come to town (see isSceneryLocked in GameState).
  scenery_bell: scenery({
    id: "scenery_bell",
    name: "School bell",
    color: 0x9a7a3a,
    recipe: { wood: 2, ore: 2 },
    benefitText: "Calls the kids in",
    description: "A bell on a post by the road. Rings out over the houses.",
    glyph: "o",
    texture: "scenery-bell",
    blocks: true,
  }),
  // The children's reading corner: Miss Hale's second wish. Lives outside
  // as scenery for now (the children's room as an interior comes later).
  scenery_reading_nook: scenery({
    id: "scenery_reading_nook",
    name: "Reading nook",
    color: 0x7a5a3a,
    recipe: { wood: 3, herbs: 2 },
    benefitText: "Slates and primers for the kids",
    description: "A bench under a plank roof, with a slate board and a shelf of primers.",
    glyph: "=",
    texture: "scenery-reading-nook",
    blocks: true,
  }),
  // Planks over the stream. Only goes on water; cover every water tile of a
  // row to make a crossing. Unlocks with Town Rank Settled (isSceneryLocked).
  scenery_bridge: scenery({
    id: "scenery_bridge",
    name: "Plank bridge",
    color: 0x8a6a3a,
    recipe: { wood: 4, scrap: 1 },
    benefitText: "Cross the creek",
    description: "Planks laid over the water. Cover every water tile in one row to walk across.",
    glyph: "=",
    texture: "scenery-bridge",
    blocks: false,
  }),
  // The hermit's delivery route: unlocks once he has both tools.
  scenery_supply_post: scenery({
    id: "scenery_supply_post",
    name: "Supply post",
    color: 0x8a6a3a,
    recipe: { wood: 3, scrap: 1 },
    benefitText: "The hermit leaves goods here",
    description: "A crate on a post. The hermit leaves what he gathers here and takes his rations from it.",
    glyph: "#",
    texture: "scenery-supply-post",
    blocks: true,
  }),
};

/** Build-menu list. The water tower is a wish reward, never offered for sale. */
export const BUILDING_LIST = Object.values(BUILDINGS).filter(
  (b) => b.id !== "water_tower",
);
export const ROAD_LIST = Object.values(ROADS);
export const SCENERY_LIST = Object.values(SCENERY);
export const PLACEABLE_LIST: PlaceableDef[] = [
  ...BUILDING_LIST,
  ...ROAD_LIST,
  ...SCENERY_LIST,
];

export function getPlaceable(id: PlaceableId): PlaceableDef {
  if (id in BUILDINGS) return BUILDINGS[id as BuildingId];
  if (id in SCENERY) return SCENERY[id as SceneryId];
  return ROADS[id as RoadId];
}

export function isSceneryId(id: string): id is SceneryId {
  return id in SCENERY;
}

/** Scenery that townsfolk and the player must walk around. */
export function isBlockingScenery(id: string): boolean {
  return isSceneryId(id) && SCENERY[id].blocks;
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
  if (!hasTradeDiscount || placeable.kind !== "building") return recipe;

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
