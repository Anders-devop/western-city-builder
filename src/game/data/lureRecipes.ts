/**
 * WES-23 Lure B — specialist recipes that raise landmarks on a staked lot.
 * Tunable content spine shared with the three-way playtest brief.
 *
 * Note: Campfire is not on main yet, so the Barkeeper recipe omits it.
 * When Campfire-first (#14) lands, add "campfire" to requiresBuildings.
 */

import type { BuildingId } from "./buildings";
import type { MaterialId } from "./materials";

/** Footprint family for lot stakes (rotation swaps 2×1). */
export type LotSize = "1x1" | "2x1" | "2x2";

export interface MarkedLot {
  id: number;
  gx: number;
  gy: number;
  size: LotSize;
  rotation: 0 | 90 | 180 | 270;
  /** Building the lure will construct here (set when reserved / building starts). */
  reservedFor?: BuildingId | null;
}

export interface LureRecipe {
  id: string;
  specialistName: string;
  builds: BuildingId;
  requiresLotSize: LotSize;
  requiresBuildings: BuildingId[];
  /** Citizen count — Mae counts; player does not. */
  requiresPopulation: number;
  requiresStashMats?: Partial<Record<MaterialId, number>>;
  maeHintLabel: string;
}

/** Landmarks that must not be free-placed from catalog once Lure B ships. */
export const LURE_LOCKED_BUILDINGS: ReadonlyArray<BuildingId> = ["saloon"];

export const LURE_RECIPES: LureRecipe[] = [
  {
    id: "lure_barkeeper",
    specialistName: "Barkeeper",
    builds: "saloon",
    requiresLotSize: "2x2",
    // Stash + Well foundation; Campfire omitted until that building exists on main
    requiresBuildings: ["stash", "well"],
    requiresPopulation: 1,
    requiresStashMats: { wood: 8, herbs: 3, hide: 2 },
    maeHintLabel: "a barkeeper for the Saloon",
  },
];

export function getLureRecipe(id: string): LureRecipe | undefined {
  return LURE_RECIPES.find((r) => r.id === id);
}

export function lotFootprint(
  size: LotSize,
  rotation: 0 | 90 | 180 | 270 = 0,
): { w: number; h: number } {
  if (size === "1x1") return { w: 1, h: 1 };
  if (size === "2x2") return { w: 2, h: 2 };
  // 2×1 swaps on 90/270
  if (rotation === 90 || rotation === 270) return { w: 1, h: 2 };
  return { w: 2, h: 1 };
}

export function lotSizeLabel(size: LotSize): string {
  if (size === "1x1") return "1×1";
  if (size === "2x1") return "2×1";
  return "2×2";
}

/** True if the staked lot is big enough for the recipe minimum. */
export function lotFitsRecipe(lot: MarkedLot, recipe: LureRecipe): boolean {
  const need = lotFootprint(recipe.requiresLotSize, 0);
  const have = lotFootprint(lot.size, lot.rotation);
  return have.w >= need.w && have.h >= need.h;
}

export function isLureLockedBuilding(id: BuildingId): boolean {
  return LURE_LOCKED_BUILDINGS.includes(id);
}
