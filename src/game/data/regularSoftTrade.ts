/**
 * Regular soft trade (Citizen life) — thin mat swaps on settled Rust / Cal Boards.
 * Same Dustwell rule as barkeeper / trader: no coin. Not a full shop.
 * Spec: docs/design/wes-regular-soft-trade-kickoff.md
 */

import {
  MATERIALS,
  type Inventory,
  type MaterialId,
} from "./materials";
import { matUnitCount } from "./traderShop";

export type RegularTrader = "rust" | "cal";

export type RegularSoftDealId =
  | "rust_buy_herbs"
  | "rust_buy_hide"
  | "rust_sell_hide"
  | "cal_buy_herbs"
  | "cal_buy_scrap"
  | "cal_sell_hide";

export type RegularSoftDealKind = "buy" | "sell";

export interface RegularSoftDeal {
  id: RegularSoftDealId;
  who: RegularTrader;
  kind: RegularSoftDealKind;
  /** Board choice label — plain pack names, no internal ids. */
  title: string;
  blurb: string;
  /** What the player pays from the pack. */
  pay: Partial<Inventory>;
  /** What the player receives into the pack. */
  get: Partial<Inventory>;
}

/**
 * Thin stock — 2 buys + 1 sell per Regular. Fair soft prices; not Trading Post depth.
 * Herbs / hide / scrap deals keep the porch read phone-short.
 */
export const REGULAR_SOFT_DEALS: RegularSoftDeal[] = [
  {
    id: "rust_buy_herbs",
    who: "rust",
    kind: "buy",
    title: "Buy herbs",
    blurb: "Porch pouch of herbs. Canyon scrap pays.",
    pay: { scrap: 1 },
    get: { herbs: 2 },
  },
  {
    id: "rust_buy_hide",
    who: "rust",
    kind: "buy",
    title: "Buy hide",
    blurb: "One soft hide scrap — herbs for the swap.",
    pay: { herbs: 2 },
    get: { hide: 1 },
  },
  {
    id: "rust_sell_hide",
    who: "rust",
    kind: "sell",
    title: "Sell hide",
    blurb: "I'll take a hide for two herbs. Soft porch deal.",
    pay: { hide: 1 },
    get: { herbs: 2 },
  },
  {
    id: "cal_buy_herbs",
    who: "cal",
    kind: "buy",
    title: "Buy herbs",
    blurb: "Porch greens. One wood covers the pouch.",
    pay: { wood: 1 },
    get: { herbs: 2 },
  },
  {
    id: "cal_buy_scrap",
    who: "cal",
    kind: "buy",
    title: "Buy scrap",
    blurb: "One scrap for the kit bag — herbs settle it.",
    pay: { herbs: 2 },
    get: { scrap: 1 },
  },
  {
    id: "cal_sell_hide",
    who: "cal",
    kind: "sell",
    title: "Sell hide",
    blurb: "Hide for two herbs. Quiet porch conversion.",
    pay: { hide: 1 },
    get: { herbs: 2 },
  },
];

export function regularSoftDealsFor(
  who: RegularTrader,
): RegularSoftDeal[] {
  return REGULAR_SOFT_DEALS.filter((d) => d.who === who);
}

export function regularSoftDealById(
  id: RegularSoftDealId,
): RegularSoftDeal | undefined {
  return REGULAR_SOFT_DEALS.find((d) => d.id === id);
}

export function formatSoftTradeCost(cost: Partial<Inventory>): string {
  return (Object.keys(cost) as MaterialId[])
    .filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${cost[k]} ${MATERIALS[k].name}`)
    .join(", ");
}

export function formatSoftTradeGain(gain: Partial<Inventory>): string {
  return formatSoftTradeCost(gain);
}

export { matUnitCount };
