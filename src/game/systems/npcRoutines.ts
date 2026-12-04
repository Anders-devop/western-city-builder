/**
 * Job × time-of-day presence for settled specialists (WES-89).
 *
 * Prefs: Day outdoor work / Eve+Night indoor where the job fits.
 * Mae hut rules stay: Day outdoors near hut; Eve+Night inside hut only.
 * Floating A only — no permanent name / period / job labels on the world.
 *
 * Town outdoor sprites and Interior presence both read this table so
 * routines aren't one-off Mae/Saloon special cases.
 */

import type { BuildingId } from "../data/buildings";
import {
  BARKEEPER_LURE,
  CAL_LURE,
  RUST_LURE,
  SCOUT_LURE,
  SMITH_LURE,
  TRADER_LURE,
  VERA_LURE,
} from "../data/lureRecipes";
import { getTownPeriod, type TownPeriod } from "./townTime";

/** Where a job puts the NPC for a period. */
export type NpcPresence = "outdoors" | "indoors";

export type NpcJobId =
  | "mae"
  | "barkeeper"
  | "smith"
  | "trader"
  | "rust"
  | "cal"
  | "vera"
  | "scout";

export interface NpcJobRoutine {
  jobId: NpcJobId;
  /** Short code identity — never drawn as a world label. */
  label: string;
  /** Day outdoor wander / work anchor building. */
  dayAnchorId: BuildingId;
  /**
   * Eve/Night indoor hangout (or same workplace).
   * Scout has no enterable tower — hangout stays the watchtower yard.
   */
  hangoutId: BuildingId;
  /** Presence by period. */
  byPeriod: Record<TownPeriod, NpcPresence>;
  /**
   * Outdoor Chebyshev wander from the day anchor.
   * Smith/trader: short consult leash. Barkeeper: wider porch. Scout: tower watch.
   */
  outdoorWanderRadius: number;
  /** Phaser texture for outdoor / indoor silhouette. */
  textureKey: string;
  tint?: number;
}

/**
 * Canonical schedules — edit here when a new specialist settles in.
 * Mae rules are intentional and must stay Day out / Eve+Night in hut.
 */
export const NPC_JOB_ROUTINES: Record<NpcJobId, NpcJobRoutine> = {
  mae: {
    jobId: "mae",
    label: "Mae",
    dayAnchorId: "maes_hut",
    hangoutId: "maes_hut",
    byPeriod: { day: "outdoors", evening: "indoors", night: "indoors" },
    outdoorWanderRadius: 4,
    textureKey: "npc-builder",
  },
  barkeeper: {
    jobId: "barkeeper",
    label: "Barkeeper",
    dayAnchorId: "saloon",
    hangoutId: "saloon",
    // Night: campfire sleep (TownScene draws mats; hide yard wander)
    byPeriod: { day: "outdoors", evening: "indoors", night: "outdoors" },
    outdoorWanderRadius: 3,
    textureKey: "npc-builder",
    tint: 0xc4a070,
  },
  smith: {
    jobId: "smith",
    label: "Smith",
    dayAnchorId: "workshop",
    hangoutId: "workshop",
    byPeriod: { day: "outdoors", evening: "indoors", night: "outdoors" },
    // Short leash — day work at the door / yard forge, not plaza wandering
    outdoorWanderRadius: 2,
    textureKey: "npc-smith",
    tint: 0xa88868,
  },
  trader: {
    jobId: "trader",
    label: "Trader",
    dayAnchorId: "trading_post",
    hangoutId: "trading_post",
    byPeriod: { day: "outdoors", evening: "indoors", night: "outdoors" },
    outdoorWanderRadius: 2,
    textureKey: "npc-trader",
    tint: 0xb89868,
  },
  rust: {
    jobId: "rust",
    label: "Rust",
    // Day porch at home; Evening Saloon; Night campfire sleep
    dayAnchorId: "rusts_cabin",
    hangoutId: "saloon",
    byPeriod: { day: "outdoors", evening: "indoors", night: "outdoors" },
    outdoorWanderRadius: 1,
    textureKey: "npc-rust",
    tint: 0xb89060,
  },
  cal: {
    jobId: "cal",
    label: "Cal",
    // WES-100: Day porch at own cabin; Evening Saloon; Night campfire sleep
    dayAnchorId: "cals_cabin",
    hangoutId: "saloon",
    byPeriod: { day: "outdoors", evening: "indoors", night: "outdoors" },
    outdoorWanderRadius: 1,
    textureKey: "npc-cal",
    tint: 0xa87858,
  },
  vera: {
    jobId: "vera",
    label: "Vera",
    // Third Regular: Day porch; Eve+Night home hangout (bed-sleep PR owns sleep)
    dayAnchorId: "veras_cabin",
    hangoutId: "veras_cabin",
    byPeriod: { day: "outdoors", evening: "indoors", night: "indoors" },
    outdoorWanderRadius: 1,
    textureKey: "npc-vera",
    tint: 0x889868,
  },
  scout: {
    jobId: "scout",
    label: "Scout",
    dayAnchorId: "watchtower",
    hangoutId: "watchtower",
    // Day/Eve tower watch; Night joins the campfire ring
    byPeriod: { day: "outdoors", evening: "outdoors", night: "outdoors" },
    outdoorWanderRadius: 2,
    textureKey: "npc-builder",
    tint: 0x6a7a48,
  },
};

const RECIPE_TO_JOB: Record<string, NpcJobId> = {
  [BARKEEPER_LURE.id]: "barkeeper",
  [SMITH_LURE.id]: "smith",
  [TRADER_LURE.id]: "trader",
  [RUST_LURE.id]: "rust",
  [CAL_LURE.id]: "cal",
  [VERA_LURE.id]: "vera",
  [SCOUT_LURE.id]: "scout",
};

export function jobIdForRecipe(recipeId: string): NpcJobId | null {
  return RECIPE_TO_JOB[recipeId] ?? null;
}

export function routineForJob(jobId: NpcJobId): NpcJobRoutine {
  return NPC_JOB_ROUTINES[jobId];
}

export function routineForRecipe(recipeId: string): NpcJobRoutine | null {
  const job = jobIdForRecipe(recipeId);
  return job ? NPC_JOB_ROUTINES[job] : null;
}

/** Presence for a job at the current (or given) period. */
export function presenceForJob(
  jobId: NpcJobId,
  period: TownPeriod = getTownPeriod(),
): NpcPresence {
  return NPC_JOB_ROUTINES[jobId].byPeriod[period];
}

export function jobIsIndoors(
  jobId: NpcJobId,
  period: TownPeriod = getTownPeriod(),
): boolean {
  return presenceForJob(jobId, period) === "indoors";
}

export function jobIsOutdoors(
  jobId: NpcJobId,
  period: TownPeriod = getTownPeriod(),
): boolean {
  return presenceForJob(jobId, period) === "outdoors";
}

/**
 * Mae indoors — same rule as before (needs hut; Eve+Night only).
 * Kept as a named helper so TownNpc / Interior stay readable.
 */
export function maeRoutineIndoors(hasMaeHut: boolean): boolean {
  if (!hasMaeHut) return false;
  return jobIsIndoors("mae");
}

/**
 * Workplace resident indoors when their hangout building exists.
 * Used by Interior sprites (barkeeper / smith / trader).
 * Night = campfire sleep outdoors — not indoors.
 */
export function workplaceRoutineIndoors(hasWorkplace: boolean): boolean {
  if (!hasWorkplace) return false;
  return getTownPeriod() === "evening";
}

/**
 * Rust Regular: needs home + Saloon; Evening at Saloon hangout.
 * Night camps by the fire.
 */
export function rustRoutineIndoors(hasHome: boolean, hasSaloon: boolean): boolean {
  if (!hasHome || !hasSaloon) return false;
  return jobIsIndoors("rust");
}

/** Cal Regular (WES-100): same home/Saloon clock as Rust. */
export function calRoutineIndoors(hasHome: boolean, hasSaloon: boolean): boolean {
  if (!hasHome || !hasSaloon) return false;
  return jobIsIndoors("cal");
}

/**
 * Vera Regular: home hangout — Eve+Night inside her cabin.
 * Bed-sleep PR may refine sleep pose; hangout placement stays home.
 */
export function veraRoutineIndoors(hasHome: boolean): boolean {
  if (!hasHome) return false;
  return jobIsIndoors("vera");
}

/** Day outdoor toast lines — short, auto-clear; never permanent labels. */
export function dayJobToast(jobId: NpcJobId): string {
  switch (jobId) {
    case "barkeeper":
      return "Barkeeper: Porch is open — food and drinks inside come evening.";
    case "smith":
      return "Smith: Yard forge first — anvil inside come evening.";
    case "trader":
      return "Trader: Scale's open — soft mats at the counter.";
    case "rust":
      return "Rust: Porch day's fine — Saloon stories come evening.";
    case "cal":
      return "Cal: Porch day's quiet — Saloon's louder come evening.";
    case "vera":
      return "Vera: Porch day's fine — home come evening.";
    case "scout":
      return "Scout: Tower watch — EXIT pings stay hot.";
    case "mae":
      return "Mae: Day's for walking Dustwell.";
  }
}
