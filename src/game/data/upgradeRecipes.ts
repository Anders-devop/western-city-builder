/**
 * A2 — Tier-2 upgrades for finished ops buildings (DC2 Georama echo).
 *
 * Same fantasy as Lure C: gather stash tax → resident works a day-aware
 * watch beat → moderate benefit bump. Not instant max; Tier 3+ later.
 */

import type { BuildingId } from "./buildings";
import type { Inventory } from "./materials";
import {
  BARKEEPER_LURE,
  SCOUT_LURE,
  SMITH_LURE,
  TRADER_LURE,
} from "./lureRecipes";

/** Building tiers — undefined / missing on saves = 1. */
export type BuildingTier = 1 | 2;

export interface UpgradeRecipe {
  id: string;
  buildingId: BuildingId;
  fromTier: 1;
  toTier: 2;
  specialistName: string;
  /** When set, that lure id must be settled before the upgrade can start. */
  requiresSpecialistId: string | null;
  requiresStashMats: Partial<Inventory>;
  maeHintLabel: string;
  benefitText: string;
  raisingToast: string;
  stageWallsToast: string;
  stageRoofToast: string;
  settledToast: string;
}

export const SALOON_T2: UpgradeRecipe = {
  id: "upgrade_saloon_t2",
  buildingId: "saloon",
  fromTier: 1,
  toTier: 2,
  specialistName: "Barkeeper",
  requiresSpecialistId: BARKEEPER_LURE.id,
  requiresStashMats: { wood: 10, herbs: 4, scrap: 4, hide: 2 },
  maeHintLabel: "beef up the Saloon",
  benefitText: "+35 max HP · stronger sip",
  raisingToast: "Barkeeper reinforcing the Saloon…",
  stageWallsToast: "Barkeeper bracing the walls…",
  stageRoofToast: "Barkeeper hanging a bigger sign…",
  settledToast: "Saloon's sturdier — constitution up!",
};

export const WORKSHOP_T2: UpgradeRecipe = {
  id: "upgrade_workshop_t2",
  buildingId: "workshop",
  fromTier: 1,
  toTier: 2,
  specialistName: "Smith",
  requiresSpecialistId: SMITH_LURE.id,
  requiresStashMats: { wood: 6, ore: 6, scrap: 4 },
  maeHintLabel: "sharpen the Workshop",
  benefitText: "+7 melee damage",
  raisingToast: "Smith upgrading the Workshop…",
  stageWallsToast: "Smith fitting a better forge…",
  stageRoofToast: "Smith tempering the tools…",
  settledToast: "Workshop's hotter — tools bite harder!",
};

export const TRADING_POST_T2: UpgradeRecipe = {
  id: "upgrade_trading_post_t2",
  buildingId: "trading_post",
  fromTier: 1,
  toTier: 2,
  specialistName: "Trader",
  requiresSpecialistId: TRADER_LURE.id,
  requiresStashMats: { wood: 6, hide: 4, relics: 1 },
  maeHintLabel: "expand the Trading Post",
  benefitText: "Cheaper recipes (−2 cheapest mat)",
  raisingToast: "Trader expanding the Trading Post…",
  stageWallsToast: "Trader stretching the awning…",
  stageRoofToast: "Trader sweet-talking caravans…",
  settledToast: "Trading Post humming — rebuilds cost less!",
};

export const WATCHTOWER_T2: UpgradeRecipe = {
  id: "upgrade_watchtower_t2",
  buildingId: "watchtower",
  fromTier: 1,
  toTier: 2,
  specialistName: "Scout",
  /** Complete tower is enough; recipe itself unlocks via Floor 7 glass scrap. */
  requiresSpecialistId: null,
  requiresStashMats: { wood: 8, ore: 4, hide: 3 },
  maeHintLabel: "raise the Watchtower",
  benefitText: "Stronger EXIT scout ping",
  raisingToast: "Scout raising the Watchtower…",
  stageWallsToast: "Scout boarding a higher perch…",
  stageRoofToast: "Scout fixing a sharper glass…",
  settledToast: "Watchtower taller — canyon trails clearer!",
};

/** Active Tier-2 recipes Mae can coach this ship. */
export const ACTIVE_UPGRADES: readonly UpgradeRecipe[] = [
  SALOON_T2,
  WORKSHOP_T2,
  TRADING_POST_T2,
  WATCHTOWER_T2,
];

export const ALL_UPGRADES: readonly UpgradeRecipe[] = [...ACTIVE_UPGRADES];

export function upgradeById(id: string): UpgradeRecipe | null {
  return ALL_UPGRADES.find((r) => r.id === id) ?? null;
}

export function upgradeForBuilding(id: BuildingId): UpgradeRecipe | null {
  return ACTIVE_UPGRADES.find((r) => r.buildingId === id) ?? null;
}

export function isUpgradeRecipeId(id: string): boolean {
  return id.startsWith("upgrade_");
}

/** Flavor only — Watchtower upgrades can proceed without Scout settled. */
export function upgradeSpecialistHint(recipe: UpgradeRecipe): string {
  if (recipe.requiresSpecialistId === SCOUT_LURE.id) {
    return recipe.specialistName;
  }
  return recipe.specialistName;
}
