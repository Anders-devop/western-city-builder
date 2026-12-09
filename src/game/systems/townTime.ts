/**
 * Dustwell time-of-day for NPC routines (Mae home schedule) + D5 period look.
 *
 * Day → Mae outdoors. Evening + night → Mae inside her hut (if built).
 * Auto-cycles for play feel; DEBUG can pin a period for Try Live checks.
 *
 * Visual tokens (Saloon Board): drive a thin sky strip + world wash so
 * Day / Evening / Night is felt, not only labeled. Night uses a strong
 * dark overlay with local light cutouts (campfire / windows) in TownScene.
 */

export type TownPeriod = "day" | "evening" | "night";

/**
 * Full day→night loop (real time).
 * Was 3 min on v1.5.0 → 9 min (3×). A5: Anders still found the clock fast —
 * now **4×** = 12 min so Lure C staging + Mae routines have room to breathe.
 *
 * At the same day/evening/night fractions (0.55 / 0.78):
 * - Day:     0–6.60 min  (0–55%)
 * - Evening: 6.60–9.36 min (55–78%)
 * - Night:   9.36–12.00 min (78–100%)
 */
export const TOWN_DAY_CYCLE_MS = 12 * 60 * 1000;

/**
 * Full day→night loops before a harvested forage node respawns.
 * Anders: trees/herbs must not come back quickly — several in-game days.
 */
export const FORAGE_REGROW_CYCLES = 3;

/** Cross-fade strip + wash when the period changes (incl. DEBUG pin). */
export const TOWN_PERIOD_TRANSITION_MS = 650;

/**
 * Monotonic in-game day index from wall clock (independent of DEBUG pin).
 * Used for forage regrowth: harvested cycle + FORAGE_REGROW_CYCLES.
 */
export function getTownCycleIndex(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / TOWN_DAY_CYCLE_MS);
}

/** Thin full-bleed sky band (logical px) at screen top under HUD chrome. */
export const SKY_STRIP_H = 36;

/** Overlay depth: above ground / sprites, below HUD (~900) and A (~1000). */
export const PERIOD_OVERLAY_DEPTH = 100;

/** Campfire light pool radius (logical px) at full night strength. */
export const LIGHT_RADIUS_CAMPFIRE = 88;

/** Window / door-face light pool radius (logical px) at full night strength. */
export const LIGHT_RADIUS_WINDOW = 42;

/** Evening local lights run at this fraction of night strength. */
export const LIGHT_STRENGTH_EVENING = 0.65;

/** Fractions of the cycle: day most of the day, then evening, then night. */
const DAY_END = 0.55;
const EVENING_END = 0.78;

/** Cycle progress (0..1) at the start of each period. */
const PERIOD_START: Record<TownPeriod, number> = {
  day: 0,
  evening: DAY_END,
  night: EVENING_END,
};

let cycleAnchorMs = Date.now();
/** When set, auto-cycle is paused on this period (DEBUG / tests). */
let periodOverride: TownPeriod | null = null;
/** When set, moon phase ignores cycle index (DEBUG / Try Live). */
let moonOverride: MoonPhase | null = null;

/**
 * 0..1 progress through the current day→night loop (wall clock).
 * Ignores DEBUG period pin so forage / construction keep ticking.
 */
export function getTownCycleProgress(nowMs: number = Date.now()): number {
  return ((nowMs - cycleAnchorMs) % TOWN_DAY_CYCLE_MS) / TOWN_DAY_CYCLE_MS;
}

export function getTownPeriod(nowMs: number = Date.now()): TownPeriod {
  if (periodOverride) return periodOverride;
  const t = getTownCycleProgress(nowMs);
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

/** Result of sleeping to a period — period look jump + skipped in-game span. */
export interface SleepUntilPeriodResult {
  /** Period woken into (always the requested target). */
  period: TownPeriod;
  /**
   * Wall-clock-equivalent ms skipped by the sleep.
   * Construction + forage should advance by this same span so Rest matches
   * waiting awake (Anders 2026-12-04).
   */
  skippedMs: number;
}

/**
 * How many full day→night cycle indices a sleep of `skippedMs` crosses
 * on the wall clock (same floor math as getTownCycleIndex).
 */
export function forageCycleDeltaForSleep(
  skippedMs: number,
  wallMs: number = Date.now(),
): number {
  if (skippedMs <= 0) return 0;
  return (
    Math.floor((wallMs + skippedMs) / TOWN_DAY_CYCLE_MS) -
    Math.floor(wallMs / TOWN_DAY_CYCLE_MS)
  );
}

/**
 * Advance the town clock to the **next** start of `target` period.
 * Clears a DEBUG period pin so lighting / Mae routines follow the real clock.
 *
 * If the player is already inside that period (or exactly on its start),
 * skips ahead to the next matching boundary (e.g. Day → next Day).
 *
 * Period look jumps via `cycleAnchorMs`. Callers must also apply `skippedMs`
 * to construction finish windows + forage harvest ages (see GameState).
 */
export function sleepUntilPeriod(
  target: TownPeriod,
  nowMs: number = Date.now(),
): SleepUntilPeriodResult {
  periodOverride = null;

  const elapsed = nowMs - cycleAnchorMs;
  const into =
    ((elapsed % TOWN_DAY_CYCLE_MS) + TOWN_DAY_CYCLE_MS) % TOWN_DAY_CYCLE_MS;
  const t = into / TOWN_DAY_CYCLE_MS;
  const targetStart = PERIOD_START[target];

  // Already at/past this period's start in the current loop → next loop.
  const cyclesAhead = t >= targetStart ? 1 : 0;
  const cycleIndex = Math.floor(elapsed / TOWN_DAY_CYCLE_MS);
  const targetAbs =
    cycleAnchorMs +
    (cycleIndex + cyclesAhead) * TOWN_DAY_CYCLE_MS +
    targetStart * TOWN_DAY_CYCLE_MS;

  const skippedMs = Math.max(0, targetAbs - nowMs);

  // Shift the anchor so wall-clock "now" reads as the target period start.
  // Lighting / Mae / resident routines keep using Date.now() + this anchor.
  cycleAnchorMs -= skippedMs;
  return { period: target, skippedMs };
}

/**
 * Wall-clock ms of the next Day→Evening / Evening→Night / Night→Day boundary.
 * Uses the same cycle anchor as getTownPeriod (ignores DEBUG pin so builds keep ticking).
 */
export function nextPeriodBoundaryMs(nowMs: number = Date.now()): number {
  const elapsed = nowMs - cycleAnchorMs;
  const into = ((elapsed % TOWN_DAY_CYCLE_MS) + TOWN_DAY_CYCLE_MS) % TOWN_DAY_CYCLE_MS;
  const t = into / TOWN_DAY_CYCLE_MS;
  let nextFrac: number;
  if (t < DAY_END) nextFrac = DAY_END;
  else if (t < EVENING_END) nextFrac = EVENING_END;
  else nextFrac = 1;
  const cycleIndex = Math.floor(elapsed / TOWN_DAY_CYCLE_MS);
  return cycleAnchorMs + cycleIndex * TOWN_DAY_CYCLE_MS + nextFrac * TOWN_DAY_CYCLE_MS;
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
 * Schedule source of truth: systems/npcRoutines.ts (WES-89).
 */
export function maeIsIndoors(_hasMaeHut: boolean): boolean {
  // Lazy import avoided — keep townTime free of circular pulls by inlining Mae rule
  // (must stay identical to NPC_JOB_ROUTINES.mae).
  // Evening and night: Mae sleeps out of sight, with or without a hut.
  const p = getTownPeriod();
  return p === "evening" || p === "night";
}

/**
 * Workplace residents (barkeeper / smith / trader): Day + Evening indoors
 * (Day = open; Evening = closing up). At Night they sleep in the back room
 * (see ownerSleepsAtHome) — this helper is only "at the workstation".
 * No workplace → always outdoors.
 * Job table: systems/npcRoutines.ts (do not fork a second schedule).
 */
export function residentIsIndoors(hasWorkplace: boolean): boolean {
  if (!hasWorkplace) return false;
  const p = getTownPeriod();
  return p === "day" || p === "evening";
}

/**
 * D3 Regular: named citizen only after a finished home dwelling exists.
 * Saloon alone is not enough — until then Saloon only gets passers-by.
 */
export function regularIsSettled(hasHome: boolean): boolean {
  return hasHome;
}

/**
 * Housed Regular schedule (WES-144): Day near home porch;
 * Evening + Night sleep in bed at home (not Saloon, not campfire).
 * `hasSaloon` kept for call-site compat — no longer required for indoors.
 * Source of truth: systems/npcRoutines.ts (housedNpcSleepsInBed).
 */
export function regularIsIndoors(hasHome: boolean, _hasSaloon = true): boolean {
  if (!regularIsSettled(hasHome)) return false;
  const p = getTownPeriod();
  return p === "evening" || p === "night";
}

/**
 * Generic resident clock for indoor-native workplaces.
 * Prefer recipe-aware helpers in npcRoutines for new call sites.
 */
export function residentScheduleIndoors(hasHangout: boolean): boolean {
  return residentIsIndoors(hasHangout);
}

/**
 * Outdoor moon phase (WES-99) — 4 discrete steps from town cycle index.
 * New = darkest Night fill; full = soft silver so silhouettes barely read.
 * Cave never uses this (pitch without torch).
 */
export type MoonPhase = "new" | "waxing" | "full" | "waning";

const MOON_PHASES: MoonPhase[] = ["new", "waxing", "full", "waning"];

/** Multi-day moon: one phase per full day→night loop. */
export function getMoonPhase(nowMs: number = Date.now()): MoonPhase {
  if (moonOverride) return moonOverride;
  const idx = ((getTownCycleIndex(nowMs) % 4) + 4) % 4;
  return MOON_PHASES[idx]!;
}

/** Pin moon phase (DEBUG). Pass null to resume cycle-index moon. */
export function setMoonPhaseOverride(phase: MoonPhase | null): void {
  moonOverride = phase;
}

export function getMoonPhaseOverride(): MoonPhase | null {
  return moonOverride;
}

/** 0 = new (darkest) … 1 = full (most silver fill). */
export function moonFillStrength(phase: MoonPhase = getMoonPhase()): number {
  switch (phase) {
    case "new":
      return 0;
    case "waxing":
    case "waning":
      return 0.45;
    case "full":
      return 1;
  }
}

/**
 * Matte Saloon Board look for strip + wash.
 * Hexes match Theme (inkMuted / accent / danger / panel / bg) — kept here
 * so this module stays Phaser-free.
 */
export interface TownPeriodLook {
  period: TownPeriod;
  /** Outdoor moon phase (meaningful at Night; Day/Eve still stamped). */
  moon: MoonPhase;
  /** Sky strip top stop. */
  stripTopColor: number;
  stripTopAlpha: number;
  /** Sky strip bottom / wash stop (soft 2-stop gradient). */
  stripBottomColor: number;
  stripBottomAlpha: number;
  /** Full-screen world overlay (multiply-ish via alpha). */
  washColor: number;
  /** Outdoor wash alpha. Interiors use half (see interiorWashAlpha). */
  washAlpha: number;
}

/** Interior wash stays readable — half outdoor strength. */
export function interiorWashAlpha(look: TownPeriodLook): number {
  return look.washAlpha * 0.5;
}

export function getTownPeriodLook(
  period: TownPeriod = getTownPeriod(),
  nowMs: number = Date.now(),
): TownPeriodLook {
  const moon = getMoonPhase(nowMs);
  switch (period) {
    case "day":
      // inkMuted brass dust @ low alpha; no world wash.
      // Wash color is Board bg (not white) so a bad snap stays matte.
      return {
        period,
        moon,
        stripTopColor: 0xc4a574,
        stripTopAlpha: 0.15,
        stripBottomColor: 0xc4a574,
        stripBottomAlpha: 0,
        washColor: 0x1a1410,
        washAlpha: 0,
      };
    case "evening":
      // accent brass dusk → danger dried-blood; dusk umber wash (deepening)
      return {
        period,
        moon,
        stripTopColor: 0xd4a05a,
        stripTopAlpha: 0.4,
        stripBottomColor: 0xa63d2e,
        stripBottomAlpha: 0.18,
        washColor: 0x8a4020,
        washAlpha: 0.26,
      };
    case "night": {
      // Relatively black Night (WES-99): moon fill softens wash toward full;
      // campfire / windows still punch local pools. Cave ignores moon.
      const fill = moonFillStrength(moon);
      // new ≈ 0.92 (near pitch away from lights) · full ≈ 0.72 (soft silver)
      const washAlpha = 0.92 - fill * 0.2;
      const washColor =
        fill > 0.7 ? 0x101418 : fill > 0.2 ? 0x0c0a0e : 0x060504;
      return {
        period,
        moon,
        stripTopColor: fill > 0.7 ? 0x1a2228 : 0x120e0c,
        stripTopAlpha: 0.92 - fill * 0.12,
        stripBottomColor: fill > 0.7 ? 0x0e1418 : 0x0a0806,
        stripBottomAlpha: 0.82 - fill * 0.1,
        washColor,
        washAlpha,
      };
    }
  }
}
