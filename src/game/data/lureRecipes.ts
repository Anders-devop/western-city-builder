/**
 * Lure C (WES-23C) recipe catalog.
 * Catalog plants a construction site; when conditions + stash tax are met,
 * a specialist finishes the building.
 *
 * First recipe: Barkeeper → Frontier Saloon.
 * Campfire is not on main yet — Mae's lure talk gates on Stash instead.
 * When #14 lands, add "campfire" to requiresBuildings.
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
  /** Lure C: catalog must plant a site before the finish can run. */
  requiresSite: true;
  maeHintLabel: string;
}

/** Cheap frame cost when placing the Saloon site from the catalog (not full benefit). */
export const SALOON_SITE_RECIPE: Partial<Inventory> = {
  wood: 4,
  scrap: 1,
};

/** Stash tax paid when the barkeeper finishes the Saloon. */
export const BARKEEPER_STASH_TAX: Partial<Inventory> = {
  wood: 8,
  herbs: 3,
  hide: 2,
};

export const BARKEEPER_LURE: LureRecipe = {
  id: "lure_barkeeper",
  specialistName: "Barkeeper",
  builds: "saloon",
  requiresLotSize: "2x2",
  requiresBuildings: ["stash", "well"],
  requiresPopulation: 1,
  requiresStashMats: BARKEEPER_STASH_TAX,
  requiresSite: true,
  maeHintLabel: "a barkeeper for the Saloon",
};

/** Focus recipe for this prototype (expand later). */
export const FOCUS_LURE: LureRecipe = BARKEEPER_LURE;

/** Buildings that use catalog → site → lure finish (Lure C). */
export function isLureSiteBuilding(id: BuildingId): boolean {
  return id === FOCUS_LURE.builds;
}

/** Recipe charged when planting a lure site from the catalog. */
export function sitePlacementRecipe(id: BuildingId): Partial<Inventory> | null {
  if (id === "saloon") return { ...SALOON_SITE_RECIPE };
  return null;
}
