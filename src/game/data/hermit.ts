/**
 * The far-bank hermit. He won't live in town, but he works for anyone who
 * equips him and keeps him fed. Every number lives here so it is easy to tune.
 *
 * Loop: bring him tools (one-off), hand over a ration (the "payment"), and
 * for the next few Forage / Cave trips he gathers a small pile of his own.
 * Walking across the creek each time is the chore; a Supply post in town
 * (placed once he has both tools) is the delivery route that removes it.
 */

import type { Inventory } from "./materials";

export interface HermitSave {
  axe: boolean;
  pick: boolean;
  /** Trips of work he still owes on the last ration. */
  rations: number;
  /** What he has gathered and not yet handed over. */
  stock: { wood: number; ore: number };
  /** He has been met once. */
  met: boolean;
}

export function defaultHermit(): HermitSave {
  return { axe: false, pick: false, rations: 0, stock: { wood: 0, ore: 0 }, met: false };
}

export function normalizeHermit(v: unknown): HermitSave {
  const d = defaultHermit();
  if (!v || typeof v !== "object") return d;
  const o = v as Partial<HermitSave>;
  const n = (x: unknown) => (typeof x === "number" && x > 0 ? Math.floor(x) : 0);
  return {
    axe: o.axe === true,
    pick: o.pick === true,
    rations: n(o.rations),
    stock: { wood: n(o.stock?.wood), ore: n(o.stock?.ore) },
    met: o.met === true,
  };
}

/** Tools he asks for, one time each. */
export const HERMIT_AXE_COST: Partial<Inventory> = { wood: 4, scrap: 2 };
export const HERMIT_PICK_COST: Partial<Inventory> = { ore: 3, scrap: 2 };

/** What one ration costs, and how many trips of work it buys. */
export const HERMIT_RATION_COST: Partial<Inventory> = { herbs: 2, hide: 1 };
export const HERMIT_RATION_TRIPS = 3;
/** Most trips of work he will hold on credit. */
export const HERMIT_RATION_CAP = 6;

/**
 * Gathered per trip you make. Deliberately small next to a real trip
 * (about 10 items): worth having, never a reason to stop going out.
 */
export const HERMIT_PER_TRIP = { wood: 2, ore: 1 } as const;
/** He stops piling up past this. */
export const HERMIT_STOCK_CAP = 8;

export interface HermitTick {
  state: HermitSave;
  /** True when he actually gathered something. */
  worked: boolean;
}

/** One player trip (Forage or Cave) passes: he works if fed and equipped. */
export function hermitWorks(s: HermitSave): HermitTick {
  if (s.rations <= 0 || (!s.axe && !s.pick)) return { state: s, worked: false };
  const stock = { ...s.stock };
  if (s.axe) stock.wood = Math.min(HERMIT_STOCK_CAP, stock.wood + HERMIT_PER_TRIP.wood);
  if (s.pick) stock.ore = Math.min(HERMIT_STOCK_CAP, stock.ore + HERMIT_PER_TRIP.ore);
  return { state: { ...s, rations: s.rations - 1, stock }, worked: true };
}

export function hermitStockTotal(s: HermitSave): number {
  return s.stock.wood + s.stock.ore;
}

export function hermitFullyEquipped(s: HermitSave): boolean {
  return s.axe && s.pick;
}

/** Lines he says, in his own gruff words. Minimal on purpose. */
export const HERMIT_LINES = {
  intro: [
    "Didn't ask for a town on my side of the creek.",
    "Still. A man with an axe and a pick could be useful to you. Bring me the gear.",
  ],
  needAxe: "An axe, and I'll fell timber for you.",
  needPick: "A pick, and I'll knock ore loose.",
  thanksAxe: "Good steel. Timber's yours.",
  thanksPick: "Good steel. Ore's yours.",
  hungry: "I work for food. Herbs and hide. Then I'm good for a few trips.",
  fed: "That'll do. Come back after your trips.",
  working: "Still at it. Go on, do your own digging.",
  nothingYet: "Nothing yet. I work while you're out.",
  collected: "Take it. Don't get used to it.",
  post: "Put a post in town. I'll leave it there. I'm not walking over your bridge.",
  full: "Plenty on hand. Come get it.",
} as const;
