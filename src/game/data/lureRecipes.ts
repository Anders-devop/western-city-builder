/**
 * Lure A (catalog + move-in): recipes that spawn a resident into a player-built landmark.
 * Building placement stays in the Build catalog — lure only gates the person.
 *
 * Keep requirements Mae-hintable (buildings + stash mats + folks). Player does not count as pop.
 */

import { BUILDINGS, type BuildingId } from "./buildings";
import type { Inventory, MaterialId } from "./materials";

export type LureRecipeId = "lure_barkeeper";

export interface LureRecipe {
  id: LureRecipeId;
  /** Short name for toasts / Mae */
  specialistName: string;
  /** Landmark the resident moves into (must already be player-placed for Lure A) */
  homeBuilding: BuildingId;
  /** Foundation buildings Dustwell needs before they'll settle */
  requiresBuildings: BuildingId[];
  /**
   * Citizen count (Mae + future residents). Player does NOT count —
   * you're the hauler, not a townsfolk census entry.
   */
  requiresPopulation: number;
  /** Mats that must be parked in the pack (stash capacity helps) before they move in */
  requiresStashMats: Partial<Inventory>;
  /** Mae's one-line label for this neighbor */
  maeHintLabel: string;
}

/**
 * Campfire-first (#14) may land later on main. If the catalog has campfire,
 * barkeeper lure waits for fire; otherwise stash + well is enough.
 */
function foundationBuildings(): BuildingId[] {
  const out: BuildingId[] = [];
  if ("campfire" in BUILDINGS) {
    out.push("campfire" as BuildingId);
  }
  out.push("stash", "well");
  return out;
}

/** Shared three-way playtest spine — barkeeper → Frontier Saloon */
export const LURE_RECIPES: Record<LureRecipeId, LureRecipe> = {
  lure_barkeeper: {
    id: "lure_barkeeper",
    specialistName: "Barkeeper",
    homeBuilding: "saloon",
    requiresBuildings: foundationBuildings(),
    requiresPopulation: 1, // Mae alone is enough for the first neighbor
    // Playtest brief example (wood 8, herbs 3, hide 2)
    requiresStashMats: { wood: 8, herbs: 3, hide: 2 },
    maeHintLabel: "a barkeeper for the Saloon",
  },
};

export const LURE_RECIPE_LIST = Object.values(LURE_RECIPES);

export function getLureRecipe(id: LureRecipeId): LureRecipe {
  return LURE_RECIPES[id];
}

/** Material ids used by a stash tax, in stable display order. */
export function lureMatKeys(mats: Partial<Inventory>): MaterialId[] {
  const order: MaterialId[] = ["wood", "ore", "hide", "herbs", "relics", "scrap"];
  return order.filter((k) => (mats[k] ?? 0) > 0);
}
