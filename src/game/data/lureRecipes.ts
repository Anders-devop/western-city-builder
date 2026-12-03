/**
 * Lure C (ship) — catalog plants an ops *site*; a named resident finishes it.
 *
 * Ops (site → gather → resident): Saloon, Workshop, Watchtower, Trading Post.
 * Infra (player finishes): Campfire, Stash, Well, Mae's hut, roads.
 *
 * Ship gate: full Barkeeper → Saloon + Workshop stub so the loop isn't Saloon-only.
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

/** Cheap frame costs when planting an ops site (not the full benefit recipe). */
export const SITE_RECIPES: Partial<Record<BuildingId, Partial<Inventory>>> = {
  saloon: { wood: 4, scrap: 1 },
  workshop: { wood: 3, scrap: 1 },
  watchtower: { wood: 3, scrap: 1 },
  trading_post: { wood: 3, hide: 1 },
};

/** Buildings that use catalog → site → resident finish (never player-finished). */
export const OPS_BUILDINGS: readonly BuildingId[] = [
  "saloon",
  "workshop",
  "watchtower",
  "trading_post",
];

export const BARKEEPER_LURE: LureRecipe = {
  id: "lure_barkeeper",
  specialistName: "Barkeeper",
  builds: "saloon",
  requiresLotSize: "2x2",
  requiresBuildings: ["campfire", "stash", "well"],
  requiresPopulation: 1,
  requiresStashMats: { wood: 8, herbs: 3, hide: 2 },
  requiresSite: true,
  maeHintLabel: "a barkeeper for the Saloon",
  raisingToast: "Barkeeper raising the Saloon…",
  settledToast: "Saloon's open — barkeeper moved in!",
};

/** Second ops stub so the system is clearly general (not Saloon-hardcoded). */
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
  raisingToast: "Smith raising the Workshop…",
  settledToast: "Workshop's up — smith moved in!",
};

/** Future stubs — catalog already plants sites; recipes unlock in later waves. */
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
  raisingToast: "Scout raising the Watchtower…",
  settledToast: "Watchtower's up — scout moved in!",
};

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
  raisingToast: "Trader raising the Trading Post…",
  settledToast: "Trading Post's open — trader moved in!",
};

/**
 * Active lure recipes Mae can coach this ship.
 * Watchtower / Trading Post stay site-plantable; finish recipes land next wave.
 */
export const ACTIVE_LURES: readonly LureRecipe[] = [BARKEEPER_LURE, SMITH_LURE];

export const ALL_LURES: readonly LureRecipe[] = [
  BARKEEPER_LURE,
  SMITH_LURE,
  SCOUT_LURE,
  TRADER_LURE,
];

export function isLureSiteBuilding(id: BuildingId): boolean {
  return (OPS_BUILDINGS as readonly string[]).includes(id);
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
