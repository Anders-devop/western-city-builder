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
  RUST_LURE,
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
  maeHintLabel: "upgrade the Saloon",
  benefitText: "+35 max HP · stronger free Sip",
  raisingToast: "The barkeeper is upgrading the Saloon…",
  stageWallsToast: "The barkeeper is reinforcing the walls…",
  stageRoofToast: "The barkeeper is hanging a bigger sign…",
  settledToast: "The Saloon is sturdier. Max HP increased!",
};

export const WORKSHOP_T2: UpgradeRecipe = {
  id: "upgrade_workshop_t2",
  buildingId: "workshop",
  fromTier: 1,
  toTier: 2,
  specialistName: "Smith",
  requiresSpecialistId: SMITH_LURE.id,
  requiresStashMats: { wood: 6, ore: 6, scrap: 4 },
  maeHintLabel: "upgrade the Workshop",
  benefitText: "+7 melee damage",
  raisingToast: "The smith is upgrading the Workshop…",
  stageWallsToast: "The smith is fitting a better forge…",
  stageRoofToast: "The smith is tempering the tools…",
  settledToast: "The Workshop is hotter. Melee damage increased!",
};

export const TRADING_POST_T2: UpgradeRecipe = {
  id: "upgrade_trading_post_t2",
  buildingId: "trading_post",
  fromTier: 1,
  toTier: 2,
  specialistName: "Trader",
  requiresSpecialistId: TRADER_LURE.id,
  requiresStashMats: { wood: 6, hide: 4, relics: 1 },
  maeHintLabel: "upgrade the Trading Post",
  benefitText: "Building costs reduced (−2 of the cheapest material)",
  raisingToast: "The trader is expanding the Trading Post…",
  stageWallsToast: "The trader is putting up a bigger awning…",
  stageRoofToast: "The trader is talking to the caravans…",
  settledToast: "The Trading Post is humming. Buildings cost less!",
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
  maeHintLabel: "upgrade the Watchtower",
  benefitText: "Stronger pulse pointing to the Cave exit",
  raisingToast: "The scout is upgrading the Watchtower…",
  stageWallsToast: "The scout is building a higher perch…",
  stageRoofToast: "The scout is fitting a better spyglass…",
  settledToast: "The Watchtower is taller. Cave exit is easier to find!",
};

/** Rust's crew puts a roof over the Well (the "well house"). */
export const WELL_T2: UpgradeRecipe = {
  id: "upgrade_well_t2",
  buildingId: "well",
  fromTier: 1,
  toTier: 2,
  specialistName: "Rust",
  requiresSpecialistId: RUST_LURE.id,
  requiresStashMats: { wood: 6, ore: 2 },
  maeHintLabel: "cover the Well",
  benefitText: "Keeps the well water clean",
  raisingToast: "Rust's crew is covering the Well…",
  stageWallsToast: "Rust's crew is building the well house walls…",
  stageRoofToast: "Rust's crew is putting a roof on the well house…",
  settledToast: "The Well has a roof now. Rust's crew can store water.",
};

/** Mae's crew turns the Stash into a Barn: bigger (2×2), roomier, and you can walk in. */
export const STASH_T2: UpgradeRecipe = {
  id: "upgrade_stash_t2",
  buildingId: "stash",
  fromTier: 1,
  toTier: 2,
  specialistName: "Mae",
  requiresSpecialistId: null,
  requiresStashMats: { wood: 12, scrap: 4, hide: 2 },
  maeHintLabel: "turn the Stash into a Barn",
  benefitText: "A 2×2 Barn you can walk into. Holds at least 3 stashes (150)",
  raisingToast: "Mae's crew is raising the Barn…",
  stageWallsToast: "The Barn walls are going up…",
  stageRoofToast: "They're nailing on the Barn roof…",
  settledToast: "The Barn is up. It holds a lot more now.",
};

/** Active Tier-2 recipes Mae can coach this ship. */
export const ACTIVE_UPGRADES: readonly UpgradeRecipe[] = [
  WELL_T2,
  SALOON_T2,
  WORKSHOP_T2,
  TRADING_POST_T2,
  WATCHTOWER_T2,
  STASH_T2,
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
