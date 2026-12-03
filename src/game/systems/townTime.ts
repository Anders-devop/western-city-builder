/**
 * Simple Dustwell time-of-day for NPC routines (Mae home schedule).
 *
 * Day → Mae outdoors. Evening + night → Mae inside her hut (if built).
 * Auto-cycles for play feel; DEBUG can pin a period for Try Live checks.
 */

export type TownPeriod = "day" | "evening" | "night";

/** Full day→night loop length (real time). Short enough for phone playtests. */
export const TOWN_DAY_CYCLE_MS = 3 * 60 * 1000;

/** Fractions of the cycle: day most of the day, then evening, then night. */
const DAY_END = 0.55;
const EVENING_END = 0.78;

let cycleAnchorMs = Date.now();
/** When set, auto-cycle is paused on this period (DEBUG / tests). */
let periodOverride: TownPeriod | null = null;

export function getTownPeriod(nowMs: number = Date.now()): TownPeriod {
  if (periodOverride) return periodOverride;
  const t = ((nowMs - cycleAnchorMs) % TOWN_DAY_CYCLE_MS) / TOWN_DAY_CYCLE_MS;
  if (t < DAY_END) return "day";
  if (t < EVENING_END) return "evening";
  return "night";
}

export function getTownPeriodOverride(): TownPeriod | null {
  return periodOverride;
}

/** Pin a period (DEBUG). Pass null to resume the auto clock. */
export function setTownPeriodOverride(period: TownPeriod | null): void {
  periodOverride = period;
  if (period === null) {
    cycleAnchorMs = Date.now();
  }
}

export function townPeriodLabel(period: TownPeriod = getTownPeriod()): string {
  switch (period) {
    case "day":
      return "Day";
    case "evening":
      return "Evening";
    case "night":
      return "Night";
  }
}

/**
 * Mae is indoors only when her hut exists and it is evening or night.
 * Without a hut she has nowhere to go — always treated as outdoors.
 */
export function maeIsIndoors(hasMaeHut: boolean): boolean {
  if (!hasMaeHut) return false;
  const p = getTownPeriod();
  return p === "evening" || p === "night";
}
