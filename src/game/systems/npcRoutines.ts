/**
 * Job × time-of-day presence — Citizen routines (WES-144).
 *
 * One table owns the fantasy:
 * - Indoor-native ops (barkeeper / smith / trader): Day + Evening at work indoors
 *   (Day = open/operating; Evening = closing up). Night = asleep in the back
 *   room of their own building (north door). Campfire mats only without a roof.
 * - Housed citizens (Mae hut, Rust/Cal cabins): Day outdoors; Eve+Night bed at home.
 * - Scout: outdoor watch Day/Eve; Night asleep in the Watchtower back room.
 *
 * Closing = start of Evening (town period). Soft-trade / Vera consume helpers —
 * do not rewrite this period table.
 *
 * Floating A only — no permanent name / period / job labels on the world.
 *
 * TODO (third-Regular / Vera PR): when `veras_cabin` + Vera job land, add
 * `vera` here with hangoutId = veras_cabin and byPeriod Eve+Night indoors —
 * reuse `housedNpcSleepsInBed` / `recipeSleepsAtHomeBed` so Vera never
 * codes Saloon Eve or campfire Night.
 */

import type { BuildingId } from "../data/buildings";
import {
  BARKEEPER_LURE,
  CAL_LURE,
  RUST_LURE,
  SCOUT_LURE,
  SMITH_LURE,
  TRADER_LURE,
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
  | "scout";
// TODO Vera: | "vera" when third Regular lands

export interface NpcJobRoutine {
  jobId: NpcJobId;
  /** Short code identity — never drawn as a world label. */
  label: string;
  /** Day outdoor wander / work anchor building (porch when outdoors). */
  dayAnchorId: BuildingId;
  /**
   * Indoor hangout when byPeriod says indoors.
   * Ops: workplace. Housed Regulars: own cabin/hut (bed sleep).
   * Scout: the watchtower (back-room bunk at Night).
   */
  hangoutId: BuildingId;
  /** Presence by period. */
  byPeriod: Record<TownPeriod, NpcPresence>;
  /**
   * Outdoor Chebyshev wander from the day anchor (Day porch / scout watch).
   * Indoor-native ops rarely use this after Day flip — kept for fallbacks.
   */
  outdoorWanderRadius: number;
  /** Phaser texture for outdoor / indoor silhouette. */
  textureKey: string;
  tint?: number;
}

/**
 * Canonical schedules — edit here when a new specialist settles in.
 * Soft-trade / Vera must not fork a second period table.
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
    // Day open; Eve closing up; Night asleep in the back room
    byPeriod: { day: "indoors", evening: "indoors", night: "indoors" },
    outdoorWanderRadius: 3,
    textureKey: "npc-builder",
    tint: 0xc4a070,
  },
  smith: {
    jobId: "smith",
    label: "Smith",
    dayAnchorId: "workshop",
    hangoutId: "workshop",
    byPeriod: { day: "indoors", evening: "indoors", night: "indoors" },
    outdoorWanderRadius: 2,
    textureKey: "npc-smith",
    tint: 0xa88868,
  },
  trader: {
    jobId: "trader",
    label: "Trader",
    dayAnchorId: "trading_post",
    hangoutId: "trading_post",
    byPeriod: { day: "indoors", evening: "indoors", night: "indoors" },
    outdoorWanderRadius: 2,
    textureKey: "npc-trader",
    tint: 0xb89868,
  },
  rust: {
    jobId: "rust",
    label: "Rust",
    // Day porch at home; Eve+Night sleep in cabin bed (not Saloon / not fire)
    dayAnchorId: "rusts_cabin",
    hangoutId: "rusts_cabin",
    byPeriod: { day: "outdoors", evening: "indoors", night: "indoors" },
    outdoorWanderRadius: 1,
    textureKey: "npc-rust",
    tint: 0xb89060,
  },
  cal: {
    jobId: "cal",
    label: "Cal",
    // Day porch at own cabin; Eve+Night sleep in cabin bed
    dayAnchorId: "cals_cabin",
    hangoutId: "cals_cabin",
    byPeriod: { day: "outdoors", evening: "indoors", night: "indoors" },
    outdoorWanderRadius: 1,
    textureKey: "npc-cal",
    tint: 0xa87858,
  },
  scout: {
    jobId: "scout",
    label: "Scout",
    dayAnchorId: "watchtower",
    hangoutId: "watchtower",
    // Outdoor watch Day/Eve; Night asleep in the tower's back room
    byPeriod: { day: "outdoors", evening: "outdoors", night: "indoors" },
    outdoorWanderRadius: 2,
    textureKey: "npc-builder",
    tint: 0x6a7a48,
  },
};

/**
 * Jobs that sleep in a personal dwelling Eve+Night once that home exists.
 * Mae is not here: she sleeps by the campfire (see GameState.ensureMaeCampfire).
 */
const HOUSED_BED_JOBS: ReadonlySet<NpcJobId> = new Set(["rust", "cal"]);
// TODO Vera: add "vera" when third Regular lands

/** Indoor-native shops — Day open, Eve closing up, Night rest elsewhere. */
const INDOOR_NATIVE_JOBS: ReadonlySet<NpcJobId> = new Set([
  "barkeeper",
  "smith",
  "trader",
]);

/** Lure recipe → building whose back room holds that resident's bed. */
const RECIPE_HOME_BUILDING: Partial<Record<string, BuildingId>> = {
  [RUST_LURE.id]: "rusts_cabin",
  [CAL_LURE.id]: "cals_cabin",
  [BARKEEPER_LURE.id]: "saloon",
  [SMITH_LURE.id]: "workshop",
  [TRADER_LURE.id]: "trading_post",
  [SCOUT_LURE.id]: "watchtower",
  // TODO Vera: [VERA_LURE.id]: "veras_cabin"
};

const RECIPE_TO_JOB: Record<string, NpcJobId> = {
  [BARKEEPER_LURE.id]: "barkeeper",
  [SMITH_LURE.id]: "smith",
  [TRADER_LURE.id]: "trader",
  [RUST_LURE.id]: "rust",
  [CAL_LURE.id]: "cal",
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
 * True for Evening / Night — the bed-sleep window for housed citizens.
 * Closing = start of Evening.
 */
export function isBedSleepPeriod(
  period: TownPeriod = getTownPeriod(),
): boolean {
  return period === "evening" || period === "night";
}

/**
 * Shop "open" window — Day only. Evening is closing up (still indoors).
 */
export function workplaceIsOperating(
  period: TownPeriod = getTownPeriod(),
): boolean {
  return period === "day";
}

/** Indoor-native job (barkeeper / smith / trader). */
export function isIndoorNativeJob(jobId: NpcJobId): boolean {
  return INDOOR_NATIVE_JOBS.has(jobId);
}

/**
 * Housed NPC sleeps in bed at home this period (Mae hut / Rust·Cal cabin).
 * Vera: same helper once her job + cabin exist.
 */
export function housedNpcSleepsInBed(
  jobId: NpcJobId,
  hasHome: boolean,
  period: TownPeriod = getTownPeriod(),
): boolean {
  if (!hasHome) return false;
  if (!HOUSED_BED_JOBS.has(jobId)) return false;
  return isBedSleepPeriod(period);
}

/**
 * Campfire Night mats — only unhoused specialists (ops / scout / mid-build crew
 * without a finished personal dwelling). Housed Regulars stay in bed at home.
 */
export function recipeSleepsAtHomeBed(
  recipeId: string,
  hasHome: boolean,
): boolean {
  const job = jobIdForRecipe(recipeId);
  if (!job) return false;
  return housedNpcSleepsInBed(job, hasHome);
}

/** Home building id for a Regular recipe, if any. */
export function homeBuildingForRecipe(recipeId: string): BuildingId | null {
  return RECIPE_HOME_BUILDING[recipeId] ?? null;
}

/**
 * Mae indoors — needs hut; Eve+Night only (bed sleep).
 * Kept as a named helper so TownNpc / Interior stay readable.
 */
export function maeRoutineIndoors(hasMaeHut: boolean): boolean {
  if (!hasMaeHut) return false;
  return jobIsIndoors("mae");
}

/**
 * Workplace resident indoors when their hangout building exists.
 * Indoor-native: Day (open) + Evening (closing up). Night = campfire if unhoused.
 */
export function workplaceRoutineIndoors(hasWorkplace: boolean): boolean {
  if (!hasWorkplace) return false;
  const p = getTownPeriod();
  return p === "day" || p === "evening";
}

/**
 * Rust Regular: needs finished cabin; Eve+Night in cabin bed (not Saloon).
 * `hasSaloon` kept for call-site compat — no longer required for indoors.
 */
export function rustRoutineIndoors(
  hasHome: boolean,
  _hasSaloon = true,
): boolean {
  return housedNpcSleepsInBed("rust", hasHome);
}

/** Cal Regular: same home-bed clock as Rust. */
export function calRoutineIndoors(
  hasHome: boolean,
  _hasSaloon = true,
): boolean {
  return housedNpcSleepsInBed("cal", hasHome);
}

/**
 * Owner is asleep in their building's back room right now.
 * - Housed (Mae, Rust, Cal): Evening + Night.
 * - Shop owners and the scout: Night only (Evening they are closing up / on watch).
 * `hasHome` = the building exists and the resident lives there.
 */
export function ownerSleepsAtHome(
  jobId: NpcJobId,
  hasHome: boolean,
  period: TownPeriod = getTownPeriod(),
): boolean {
  if (!hasHome) return false;
  if (HOUSED_BED_JOBS.has(jobId)) return isBedSleepPeriod(period);
  return period === "night";
}

/** Same as ownerSleepsAtHome, looked up by lure recipe id. */
export function recipeOwnerSleepsAtHome(
  recipeId: string,
  hasHome: boolean,
  period: TownPeriod = getTownPeriod(),
): boolean {
  const job = jobIdForRecipe(recipeId);
  return job ? ownerSleepsAtHome(job, hasHome, period) : false;
}

/** Soft toast when the player tries to talk to a bed sleeper. */
export const BED_SLEEP_TALK_TOAST = "They're asleep";

/** Soft toast when an indoor shop is winding down after closing. */
export const WORKPLACE_CLOSING_TOAST = "Closing for the evening";

/** Short toast lines — auto-clear; never permanent labels. */
export function dayJobToast(jobId: NpcJobId): string {
  switch (jobId) {
    case "barkeeper":
      return "Barkeeper: The bar is open. Come inside for food and drinks.";
    case "smith":
      return "Smith: The forge is hot. Come inside to craft tools.";
    case "trader":
      return "Trader: The counter is open. Come inside to trade.";
    case "rust":
      return "Rust: Nice day for the porch. I'll head home when it gets dark.";
    case "cal":
      return "Cal: Quiet day on the porch. I'll head home in the evening.";
    case "scout":
      return "Scout: I'm watching from the tower. I can point you to the Cave exit.";
    case "mae":
      return "Mae: I spend the day walking around Dustwell.";
  }
}
