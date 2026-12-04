/**
 * Trading Post shop (WES-98) — soft-mat buy (and one optional sell) at the settled Trader.
 * Same Dustwell rule as barkeeper: no coin. Cave/Forest mats convert into Georama fuel.
 * tradeDiscount (Post benefit) cheapens the cheapest pay mat by N steps (floor 1).
 */

import {
  MATERIALS,
  type Inventory,
  type MaterialId,
} from "./materials";

export type TraderDealId =
  | "buy_wood"
  | "buy_scrap"
  | "buy_ore"
  | "sell_hide";

export type TraderDealKind = "buy" | "sell";

export interface TraderDeal {
  id: TraderDealId;
  kind: TraderDealKind;
  /** Board choice label — plain pack names, no internal ids. */
  title: string;
  blurb: string;
  /** What the player pays from the pack. */
  pay: Partial<Inventory>;
  /** What the player receives into the pack. */
  get: Partial<Inventory>;
}

/**
 * v1 stock — 3 buys + 1 sell. Keep ≤4 so Board choices stay phone-readable.
 * Pay amounts are base prices before tradeDiscount.
 */
export const TRADER_DEALS: TraderDeal[] = [
  {
    id: "buy_wood",
    kind: "buy",
    title: "Buy wood",
    blurb: "Five planks for the yard. Soft mats in, Georama fuel out.",
    pay: { herbs: 2 },
    get: { wood: 5 },
  },
  {
    id: "buy_scrap",
    kind: "buy",
    title: "Buy scrap",
    blurb: "Three scraps for ops and lure tax. Canyon ore pays.",
    pay: { ore: 2 },
    get: { scrap: 3 },
  },
  {
    id: "buy_ore",
    kind: "buy",
    title: "Buy ore",
    blurb: "Two canyon ore — when the flats ran dry and the Cave paid.",
    pay: { scrap: 3 },
    get: { ore: 2 },
  },
  {
    id: "sell_hide",
    kind: "sell",
    title: "Sell hide",
    blurb: "One hide for two herbs. Soft conversion at the counter.",
    pay: { hide: 1 },
    get: { herbs: 2 },
  },
];

export function traderDealById(id: TraderDealId): TraderDeal | undefined {
  return TRADER_DEALS.find((d) => d.id === id);
}

/** Count stacked mat units in a partial inventory. */
export function matUnitCount(partial: Partial<Inventory>): number {
  return (Object.keys(partial) as MaterialId[]).reduce(
    (sum, k) => sum + (partial[k] ?? 0),
    0,
  );
}

/**
 * Apply Trading Post tradeDiscount: subtract N from the cheapest pay mat (floor 1).
 * Mirrors effectiveRecipe so shop prices feel the Post benefit.
 */
export function discountedShopPay(
  pay: Partial<Inventory>,
  discountSteps: number,
): Partial<Inventory> {
  const next: Partial<Inventory> = { ...pay };
  if (discountSteps <= 0) return next;

  const keys = (Object.keys(next) as MaterialId[]).filter(
    (k) => (next[k] ?? 0) > 0,
  );
  if (keys.length === 0) return next;

  keys.sort((a, b) => (next[a] ?? 0) - (next[b] ?? 0));
  const cheapest = keys[0]!;
  const cut = Math.max(1, Math.floor(discountSteps));
  next[cheapest] = Math.max(1, (next[cheapest] ?? 1) - cut);
  return next;
}

export function formatTradeCost(cost: Partial<Inventory>): string {
  return (Object.keys(cost) as MaterialId[])
    .filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${cost[k]} ${MATERIALS[k].name}`)
    .join(", ");
}

export function formatTradeGain(gain: Partial<Inventory>): string {
  return (Object.keys(gain) as MaterialId[])
    .filter((k) => (gain[k] ?? 0) > 0)
    .map((k) => `${gain[k]} ${MATERIALS[k].name}`)
    .join(", ");
}

/** True when discount changed at least one pay amount vs base. */
export function payWasDiscounted(
  base: Partial<Inventory>,
  priced: Partial<Inventory>,
): boolean {
  const keys = new Set([
    ...(Object.keys(base) as MaterialId[]),
    ...(Object.keys(priced) as MaterialId[]),
  ]);
  for (const k of keys) {
    if ((base[k] ?? 0) !== (priced[k] ?? 0)) return true;
  }
  return false;
}
