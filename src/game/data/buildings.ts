/**
 * Georama-lite building catalog.
 * Place one building per empty town plot; each grants a simple benefit.
 */

import type { Inventory, MaterialId } from "./materials";

export type BuildingId =
  | "stash"
  | "well"
  | "saloon"
  | "workshop"
  | "watchtower"
  | "trading_post";

export type BenefitId =
  | "stashBonus"
  | "healBonus"
  | "maxHpBonus"
  | "damageBonus"
  | "dungeonHint"
  | "tradeDiscount";

export interface BuildingDef {
  id: BuildingId;
  name: string;
  /** Dusty western color for placeholder art */
  color: number;
  recipe: Partial<Inventory>;
  benefit: BenefitId;
  /** Plain-language benefit for the build UI */
  benefitText: string;
  description: string;
}

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  stash: {
    id: "stash",
    name: "Stash Shed",
    color: 0x6b4f2a,
    // Cheap first build so one forage trip can almost unlock it
    recipe: { wood: 6, scrap: 2 },
    benefit: "stashBonus",
    benefitText: "+20 inventory capacity",
    description: "A dry shed so your haul doesn't blow away.",
  },
  well: {
    id: "well",
    name: "Town Well",
    color: 0x4a6572,
    recipe: { wood: 5, ore: 4, herbs: 2 },
    benefit: "healBonus",
    benefitText: "Heal +15 when returning to town",
    description: "Cool water for weary prospectors.",
  },
  saloon: {
    id: "saloon",
    name: "Frontier Saloon",
    color: 0x8b3a2a,
    recipe: { wood: 12, hide: 4, herbs: 3 },
    benefit: "maxHpBonus",
    benefitText: "+20 max HP",
    description: "Rest, stories, and a sturdier constitution.",
  },
  workshop: {
    id: "workshop",
    name: "Tinker Workshop",
    color: 0x7a5c3a,
    recipe: { wood: 6, ore: 8, scrap: 5 },
    benefit: "damageBonus",
    benefitText: "+4 melee damage",
    description: "Sharpen tools and reinforce your gear.",
  },
  watchtower: {
    id: "watchtower",
    name: "Watchtower",
    color: 0x5a4632,
    recipe: { wood: 10, ore: 3, hide: 2 },
    benefit: "dungeonHint",
    benefitText: "Shows exit direction in dungeon",
    description: "Scout the canyon trails from above.",
  },
  trading_post: {
    id: "trading_post",
    name: "Trading Post",
    color: 0x9a7b4a,
    recipe: { wood: 7, hide: 5, relics: 1 },
    benefit: "tradeDiscount",
    benefitText: "Cheaper rebuild recipes (−1 cheapest mat)",
    description: "Swap goods with passing caravans.",
  },
};

export const BUILDING_LIST = Object.values(BUILDINGS);

/** Apply trading-post discount: subtract 1 from the cheapest required material. */
export function effectiveRecipe(
  building: BuildingDef,
  hasTradeDiscount: boolean,
): Partial<Inventory> {
  const recipe = { ...building.recipe };
  if (!hasTradeDiscount) return recipe;

  const keys = (Object.keys(recipe) as MaterialId[]).filter(
    (k) => (recipe[k] ?? 0) > 0,
  );
  if (keys.length === 0) return recipe;

  keys.sort((a, b) => (recipe[a] ?? 0) - (recipe[b] ?? 0));
  const cheapest = keys[0]!;
  recipe[cheapest] = Math.max(1, (recipe[cheapest] ?? 1) - 1);
  return recipe;
}
