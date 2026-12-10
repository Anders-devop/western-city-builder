/**
 * Lure C (ship) — catalog plants an ops/dwelling *site*; a named resident finishes it.
 *
 * Ops (site → gather → resident): Saloon, Workshop, Watchtower, Trading Post.
 * Dwellings (same pipeline): Rust's Cabin — home before a named Regular belongs.
 * Infra (player finishes): Campfire, Stash, Well, Mae's hut, Homestead, roads.
 *
 * Ship gate: Barkeeper → Saloon, then Rust cabin so Georama citizens need roofs.
 */

import type { BuildingId } from "./buildings";
import type { Inventory } from "./materials";

export type LotSize = "1x1" | "2x1" | "2x2";

export interface LureRecipe {
  id: string;
  specialistName: string;
  builds: BuildingId;
  requiresLotSize: LotSize;
  requiresBuildings: BuildingId[];
  /** Citizens only — player does not count. */
  requiresPopulation: number;
  requiresStashMats: Partial<Inventory>;
  requiresSite: true;
  maeHintLabel: string;
  /** Short toast while they raise the frame. */
  raisingToast: string;
  /** Toast when the building unlocks. */
  settledToast: string;
}

/** Cheap frame costs when planting an ops/dwelling site (not the full benefit recipe). */
export const SITE_RECIPES: Partial<Record<BuildingId, Partial<Inventory>>> = {
  saloon: { wood: 4, scrap: 1 },
  workshop: { wood: 3, scrap: 1 },
  watchtower: { wood: 3, scrap: 1 },
  trading_post: { wood: 3, hide: 1 },
  rusts_cabin: { wood: 3, scrap: 1 },
  cals_cabin: { wood: 3, scrap: 1 },
};

/** Workplace ops that use catalog → site → resident finish (never player-finished). */
export const OPS_BUILDINGS: readonly BuildingId[] = [
  "saloon",
  "workshop",
  "watchtower",
  "trading_post",
];

/**
 * Homes that use the same Lure C site → construct → complete pipeline.
 * Saloon is hangout — never treat a dwelling as the Regular's workplace.
 */
export const DWELLING_BUILDINGS: readonly BuildingId[] = [
  "rusts_cabin",
  "cals_cabin",
];

export const BARKEEPER_LURE: LureRecipe = {
  id: "lure_barkeeper",
  specialistName: "Barkeeper",
  builds: "saloon",
  requiresLotSize: "2x2",
  requiresBuildings: ["campfire", "stash", "well"],
  requiresPopulation: 1,
  // A5: scrap tax so Saloon can't finish on Forest soft-cap alone (campfire+stash)
  requiresStashMats: { wood: 8, herbs: 3, hide: 2, scrap: 2 },
  requiresSite: true,
  maeHintLabel: "a barkeeper for the Saloon",
  raisingToast: "The barkeeper is building the Saloon…",
  settledToast: "The Saloon is open. The barkeeper moved in!",
};

/**
 * Second ops lure (full Lure C path) — proves ops aren't Saloon-only.
 * Day: smith outdoors by the Workshop. Eve/Night: inside at the anvil.
 */
export const SMITH_LURE: LureRecipe = {
  id: "lure_smith",
  specialistName: "Smith",
  builds: "workshop",
  requiresLotSize: "2x1",
  requiresBuildings: ["campfire", "stash"],
  requiresPopulation: 1,
  requiresStashMats: { wood: 4, ore: 3, scrap: 2 },
  requiresSite: true,
  maeHintLabel: "a smith for the Workshop",
  raisingToast: "The smith is building the Workshop…",
  settledToast: "The Workshop is open. The smith moved in!",
};

/**
 * D3 Regular — named citizen only after this cabin finishes.
 * Until then Saloon gets passers-by only (Saloon ≠ home).
 */
export const RUST_LURE: LureRecipe = {
  id: "lure_rust",
  specialistName: "Rust",
  builds: "rusts_cabin",
  requiresLotSize: "1x1",
  requiresBuildings: ["campfire", "stash", "saloon"],
  requiresPopulation: 2,
  requiresStashMats: { wood: 5, scrap: 2, hide: 1 },
  requiresSite: true,
  maeHintLabel: "a cabin for Rust (a regular customer)",
  raisingToast: "Rust is building his cabin…",
  settledToast: "Neighbor settled in. Rust has his own porch now!",
};

/**
 * WES-100 — second dwelling Regular. Needs Rust's roof first so Georama
 * teaches "another roof means another neighbor" (not a Saloon-only unlock).
 */
export const CAL_LURE: LureRecipe = {
  id: "lure_cal",
  specialistName: "Cal",
  builds: "cals_cabin",
  requiresLotSize: "1x1",
  requiresBuildings: ["campfire", "stash", "saloon", "rusts_cabin"],
  requiresPopulation: 3,
  requiresStashMats: { wood: 5, scrap: 2, hide: 1 },
  requiresSite: true,
  maeHintLabel: "a cabin for Cal (another regular customer)",
  raisingToast: "Cal is building his cabin…",
  settledToast: "Cal has a cabin and a porch now!",
};

/**
 * Watchtower finish — unlocks via Floor 3 blueprint scrap (D4g Geostones-lite).
 * Catalog row stays sealed until the same scrap is claimed.
 */
export const SCOUT_LURE: LureRecipe = {
  id: "lure_scout",
  specialistName: "Scout",
  builds: "watchtower",
  requiresLotSize: "2x1",
  requiresBuildings: ["campfire", "stash"],
  requiresPopulation: 1,
  requiresStashMats: { wood: 5, ore: 2, hide: 1 },
  requiresSite: true,
  maeHintLabel: "a scout for the Watchtower",
  raisingToast: "The scout is building the Watchtower…",
  settledToast: "The Watchtower is open. The scout moved in!",
};

/**
 * Third ops lure (full Lure C path) — caravan desk after Saloon + Workshop.
 * Day: trader outdoors by the Post. Eve/Night: inside at the counter.
 * Needs a canyon relic in the stash tax so Cave stays on the critical path.
 */
export const TRADER_LURE: LureRecipe = {
  id: "lure_trader",
  specialistName: "Trader",
  builds: "trading_post",
  requiresLotSize: "2x1",
  requiresBuildings: ["campfire", "stash"],
  requiresPopulation: 1,
  requiresStashMats: { wood: 5, hide: 3, relics: 1 },
  requiresSite: true,
  maeHintLabel: "a trader for the Trading Post",
  raisingToast: "The trader is building the Trading Post…",
  settledToast: "The Trading Post is open. The trader moved in!",
};

/**
 * The Schoolhouse is paid for in full when placed (see GameState.placeAt), then
 * goes up in stages like the other buildings. Not coached by Mae, so it is
 * in ALL_LURES (for the construction clock) but not ACTIVE_LURES.
 */
export const SCHOOL_BUILD: LureRecipe = {
  id: "build_schoolhouse",
  specialistName: "The crew",
  builds: "schoolhouse",
  requiresLotSize: "2x2",
  requiresBuildings: [],
  requiresPopulation: 0,
  requiresStashMats: {},
  requiresSite: true,
  maeHintLabel: "the schoolhouse",
  raisingToast: "The schoolhouse is going up…",
  settledToast: "The schoolhouse is finished. Miss Hale can open the doors.",
};

/**
 * Base lure recipes Mae can coach without a Canyon scrap.
 * Scout joins via GameState.unlockedLures() after Floor 3 tower plans.
 */
export const ACTIVE_LURES: readonly LureRecipe[] = [
  BARKEEPER_LURE,
  SMITH_LURE,
  TRADER_LURE,
  RUST_LURE,
  CAL_LURE,
];

export const ALL_LURES: readonly LureRecipe[] = [
  BARKEEPER_LURE,
  SMITH_LURE,
  RUST_LURE,
  CAL_LURE,
  SCOUT_LURE,
  TRADER_LURE,
  SCHOOL_BUILD,
];

export function isLureSiteBuilding(id: BuildingId): boolean {
  return (
    (OPS_BUILDINGS as readonly string[]).includes(id) ||
    (DWELLING_BUILDINGS as readonly string[]).includes(id)
  );
}

export function isDwellingLureBuilding(id: BuildingId): boolean {
  return (DWELLING_BUILDINGS as readonly string[]).includes(id);
}

export function sitePlacementRecipe(id: BuildingId): Partial<Inventory> | null {
  const site = SITE_RECIPES[id];
  return site ? { ...site } : null;
}

export function lureForBuilding(id: BuildingId): LureRecipe | null {
  return ALL_LURES.find((r) => r.builds === id) ?? null;
}

export function lureById(id: string): LureRecipe | null {
  return ALL_LURES.find((r) => r.id === id) ?? null;
}

export function activeLureForBuilding(id: BuildingId): LureRecipe | null {
  return ACTIVE_LURES.find((r) => r.builds === id) ?? null;
}
