/**
 * Barkeeper goods trade (first citizen shop slice).
 * Pay soft mats already in the pack — no gold. Food / drink are pack consumables.
 * Sip at the bar prop stays a separate free soft heal.
 */

import {
  MATERIALS,
  type Inventory,
  type MaterialId,
} from "./materials";

export type ConsumableId = "food" | "drink";

export interface ConsumableDef {
  id: ConsumableId;
  name: string;
  /** HP restored when used from the pack. */
  heal: number;
  tip: string;
  /** BootScene silhouette key. */
  icon: string;
}

export const CONSUMABLES: Record<ConsumableId, ConsumableDef> = {
  food: {
    id: "food",
    name: "Food",
    heal: 20,
    tip: "Saloon plate. Eat it from your pack to heal.",
    icon: "icon-consumable-food",
  },
  drink: {
    id: "drink",
    name: "Drink",
    heal: 12,
    tip: "Drink from the bar. Use it from your pack to heal.",
    icon: "icon-consumable-drink",
  },
};

export const CONSUMABLE_IDS = Object.keys(CONSUMABLES) as ConsumableId[];

export type ConsumableBag = Record<ConsumableId, number>;

export function emptyConsumables(): ConsumableBag {
  return { food: 0, drink: 0 };
}

export function consumableTotal(bag: ConsumableBag): number {
  return CONSUMABLE_IDS.reduce((sum, id) => sum + (bag[id] ?? 0), 0);
}

export interface BarkeeperOffer {
  id: ConsumableId;
  /** Board choice label (no permanent world label). */
  title: string;
  blurb: string;
  cost: Partial<Inventory>;
}

/** Soft mat prices — herbs for food, scrap for drinks. */
export const BARKEEPER_OFFERS: BarkeeperOffer[] = [
  {
    id: "food",
    title: "Buy food",
    blurb: "A hot meal. Keep it in your pack and eat it when you need to heal.",
    cost: { herbs: 2 },
  },
  {
    id: "drink",
    title: "Buy drink",
    blurb: "A drink from the tap. Keep it in your pack to heal later. This is different from the free Sip at the bar.",
    cost: { scrap: 1 },
  },
];

export function formatTradeCost(cost: Partial<Inventory>): string {
  return (Object.keys(cost) as MaterialId[])
    .filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${cost[k]} ${MATERIALS[k].name}`)
    .join(", ");
}

export function consumableIconKey(id: ConsumableId): string {
  return CONSUMABLES[id].icon;
}
