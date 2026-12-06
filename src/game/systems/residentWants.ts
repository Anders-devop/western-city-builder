/**
 * Immigrant wants v1 — one settled barkeeper, one layout condition.
 * DC2 Georama: Ask → Well near Saloon → porch lantern payoff.
 */

import { BUILDINGS, type BuildingId } from "../data/buildings";
import { TILE, footprintTiles } from "../data/townGrid";
import type { Inventory } from "../data/materials";
import type { PlacedBuilding } from "../GameState";

export const BARKEEPER_WANT_ID = "want_barkeeper_well_nearby" as const;

export type ResidentWantStatus =
  | "idle"
  | "active"
  | "building"
  | "satisfied";

export interface ResidentWantState {
  wantId: typeof BARKEEPER_WANT_ID;
  status: ResidentWantStatus;
  rewarded?: boolean;
  /** Path B: wall-clock ms when lantern finish lands. */
  buildingEndsAt?: number;
}

export interface RustWantState {
  wantId: typeof RUST_WANT_ID;
  status: ResidentWantStatus;
  rewarded?: boolean;
}

export interface CalWantState {
  wantId: typeof CAL_WANT_ID;
  status: ResidentWantStatus;
  rewarded?: boolean;
}

export type ResidentWantsSave = {
  barkeeper?: ResidentWantState;
  /** Optional second active want (set 1 — after zone highlight). */
  rust?: RustWantState;
  /** Soft multi-want expand — Cal Well near cabin (Neighbors deepen). */
  cal?: CalWantState;
};

/** Path B mat tax — small porch lantern kit. */
export const PORCH_LANTERN_TAX: Partial<Inventory> = {
  wood: 2,
  scrap: 1,
};

/** Layout want: civic must be within this Chebyshev distance of Saloon. */
export const WANT_LAYOUT_RADIUS = 2;

/**
 * Soft cap for concurrent active layout wants (set 1).
 * Highlight must Pass before stacking Board chrome — barkeeper + Rust.
 */
export const MAX_ACTIVE_RESIDENT_WANTS = 2;

/** Preferred civic for the barkeeper want (catalog-ready). */
export const WANT_LAYOUT_BUILDING: BuildingId = "well";

/** Fallback if Well somehow unavailable — still layout-readable. */
export const WANT_LAYOUT_FALLBACK: BuildingId = "campfire";

/** Rust second want — Campfire within 2 of cabin (cabin home fantasy). */
export const RUST_WANT_ID = "want_rust_fire_nearby" as const;
export const RUST_WANT_LAYOUT_BUILDING: BuildingId = "campfire";
export const RUST_WANT_LAYOUT_RADIUS = 2;

/** Cal soft multi-want — Well within 2 of Cal cabin (Neighbors deepen). */
export const CAL_WANT_ID = "want_cal_well_nearby" as const;
export const CAL_WANT_LAYOUT_BUILDING: BuildingId = "well";
export const CAL_WANT_LAYOUT_RADIUS = 2;

export function defaultResidentWants(): ResidentWantsSave {
  return {};
}

export function normalizeResidentWants(raw: unknown): ResidentWantsSave {
  if (!raw || typeof raw !== "object") return defaultResidentWants();
  const bag = raw as ResidentWantsSave;
  const out: ResidentWantsSave = {};
  const b = bag.barkeeper;
  if (b && typeof b === "object") {
    const status = normalizeStatus(b.status);
    if (status) {
      const next: ResidentWantState = {
        wantId: BARKEEPER_WANT_ID,
        status,
      };
      if (b.rewarded) next.rewarded = true;
      if (
        typeof b.buildingEndsAt === "number" &&
        Number.isFinite(b.buildingEndsAt)
      ) {
        next.buildingEndsAt = b.buildingEndsAt;
      }
      out.barkeeper = next;
    }
  }
  const r = bag.rust;
  if (r && typeof r === "object") {
    const status = normalizeStatus(r.status);
    if (status) {
      const next: RustWantState = {
        wantId: RUST_WANT_ID,
        status,
      };
      if (r.rewarded) next.rewarded = true;
      out.rust = next;
    }
  }
  const c = bag.cal;
  if (c && typeof c === "object") {
    const status = normalizeStatus(c.status);
    if (status) {
      const next: CalWantState = {
        wantId: CAL_WANT_ID,
        status,
      };
      if (c.rewarded) next.rewarded = true;
      out.cal = next;
    }
  }
  return out;
}

/**
 * Soft yard tiles to glow for an active layout want (no text).
 * Outline ring only (Chebyshev == radius) so two wants don't flood the yard.
 */
export function wantZoneTiles(
  placements: PlacedBuilding[],
  radius: number = WANT_LAYOUT_RADIUS,
): Array<{ gx: number; gy: number }> {
  const saloon = placements.find((p) => p.buildingId === "saloon");
  if (!isCompleteLandmark(saloon)) return [];
  return layoutWantRingTiles(saloon!, radius);
}

/** Rust want: Campfire within radius of finished cabin. */
export function isRustFireLayoutMet(placements: PlacedBuilding[]): boolean {
  const cabin = placements.find((p) => p.buildingId === "rusts_cabin");
  if (!isCompleteLandmark(cabin)) return false;
  const fire = placements.find((p) => p.buildingId === RUST_WANT_LAYOUT_BUILDING);
  if (!isCompleteLandmark(fire)) return false;
  return footprintChebyshev(cabin!, fire!) <= RUST_WANT_LAYOUT_RADIUS;
}

export function rustWantZoneTiles(
  placements: PlacedBuilding[],
): Array<{ gx: number; gy: number }> {
  const cabin = placements.find((p) => p.buildingId === "rusts_cabin");
  if (!isCompleteLandmark(cabin)) return [];
  return layoutWantRingTiles(cabin!, RUST_WANT_LAYOUT_RADIUS);
}

/** Cal want: Well within radius of finished Cal cabin. */
export function isCalWellLayoutMet(placements: PlacedBuilding[]): boolean {
  const cabin = placements.find((p) => p.buildingId === "cals_cabin");
  if (!isCompleteLandmark(cabin)) return false;
  const well = placements.find((p) => p.buildingId === CAL_WANT_LAYOUT_BUILDING);
  if (!isCompleteLandmark(well)) return false;
  return footprintChebyshev(cabin!, well!) <= CAL_WANT_LAYOUT_RADIUS;
}

export function calWantZoneTiles(
  placements: PlacedBuilding[],
): Array<{ gx: number; gy: number }> {
  const cabin = placements.find((p) => p.buildingId === "cals_cabin");
  if (!isCompleteLandmark(cabin)) return [];
  return layoutWantRingTiles(cabin!, CAL_WANT_LAYOUT_RADIUS);
}

/** Human-readable shortage for Cal Ask Board. */
export function calLayoutShortage(placements: PlacedBuilding[]): string {
  const cabin = placements.find((p) => p.buildingId === "cals_cabin");
  if (!isCompleteLandmark(cabin)) {
    return "Cal's cabin isn't finished yet.";
  }
  const well = placements.find((p) => p.buildingId === CAL_WANT_LAYOUT_BUILDING);
  if (!isCompleteLandmark(well)) {
    return "There's no well yet. Build a Town Well near Cal's porch.";
  }
  const dist = footprintChebyshev(cabin!, well!);
  if (dist > CAL_WANT_LAYOUT_RADIUS) {
    return `The well is too far away (${dist} tiles; it must be within ${CAL_WANT_LAYOUT_RADIUS}).`;
  }
  return "";
}

/**
 * Perimeter cells at exactly `radius` from any footprint tile.
 * Skips interior fill + building footprint itself so dual wants stay light.
 */
function layoutWantRingTiles(
  anchor: PlacedBuilding,
  radius: number,
): Array<{ gx: number; gy: number }> {
  const { w, h } = rotatedSize(anchor);
  const footprint = footprintTiles(anchor.gx, anchor.gy, w, h);
  const footprintSet = new Set(footprint.map((t) => `${t.gx},${t.gy}`));
  const best = new Map<string, number>();
  for (const t of footprint) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (d === 0 || d > radius) continue;
        const gx = t.gx + dx;
        const gy = t.gy + dy;
        const key = `${gx},${gy}`;
        if (footprintSet.has(key)) continue;
        const prev = best.get(key);
        if (prev == null || d < prev) best.set(key, d);
      }
    }
  }
  const out: Array<{ gx: number; gy: number }> = [];
  for (const [key, d] of best) {
    if (d !== radius) continue;
    const [gx, gy] = key.split(",").map(Number) as [number, number];
    out.push({ gx, gy });
  }
  return out;
}

function normalizeStatus(raw: unknown): ResidentWantStatus | null {
  if (
    raw === "idle" ||
    raw === "active" ||
    raw === "building" ||
    raw === "satisfied"
  ) {
    return raw;
  }
  return null;
}

function chebyshev(
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/** Min Chebyshev distance between any tile of A and any tile of B. */
export function footprintChebyshev(
  a: PlacedBuilding,
  b: PlacedBuilding,
): number {
  const af = rotatedSize(a);
  const bf = rotatedSize(b);
  const aTiles = footprintTiles(a.gx, a.gy, af.w, af.h);
  const bTiles = footprintTiles(b.gx, b.gy, bf.w, bf.h);
  let best = Infinity;
  for (const at of aTiles) {
    for (const bt of bTiles) {
      best = Math.min(best, chebyshev(at.gx, at.gy, bt.gx, bt.gy));
    }
  }
  return best;
}

function rotatedSize(p: PlacedBuilding): { w: number; h: number } {
  const def = BUILDINGS[p.buildingId];
  const rot = p.rotation ?? 0;
  if (rot === 90 || rot === 270) {
    return { w: def.footprint.h, h: def.footprint.w };
  }
  return { w: def.footprint.w, h: def.footprint.h };
}

export function isCompleteLandmark(p: PlacedBuilding | undefined): boolean {
  return !!p && (p.phase ?? "complete") === "complete";
}

/**
 * True when a finished Well (or Campfire fallback) sits ≤2 tiles from Saloon.
 */
export function isBarkeeperLayoutMet(
  placements: PlacedBuilding[],
): boolean {
  const saloon = placements.find((p) => p.buildingId === "saloon");
  if (!isCompleteLandmark(saloon)) return false;

  const well = placements.find((p) => p.buildingId === WANT_LAYOUT_BUILDING);
  if (isCompleteLandmark(well)) {
    return footprintChebyshev(saloon!, well!) <= WANT_LAYOUT_RADIUS;
  }

  const fire = placements.find((p) => p.buildingId === WANT_LAYOUT_FALLBACK);
  if (isCompleteLandmark(fire)) {
    return footprintChebyshev(saloon!, fire!) <= WANT_LAYOUT_RADIUS;
  }
  return false;
}

/** Human-readable shortage for the Ask Board. */
export function barkeeperLayoutShortage(
  placements: PlacedBuilding[],
): string {
  const saloon = placements.find((p) => p.buildingId === "saloon");
  if (!isCompleteLandmark(saloon)) {
    return "Saloon isn't finished yet.";
  }
  const well = placements.find((p) => p.buildingId === WANT_LAYOUT_BUILDING);
  if (!isCompleteLandmark(well)) {
    return "There's no well yet. Build a Town Well near the Saloon.";
  }
  const dist = footprintChebyshev(saloon!, well!);
  if (dist > WANT_LAYOUT_RADIUS) {
    return `The well is too far away (${dist} tiles; it must be within ${WANT_LAYOUT_RADIUS}).`;
  }
  return "";
}

/**
 * Porch lantern world position — south edge of Saloon, slightly past the door.
 * Prop only (no collider / catalog row).
 */
export function porchLanternWorldPos(
  placements: PlacedBuilding[],
): { x: number; y: number } | null {
  const saloon = placements.find((p) => p.buildingId === "saloon");
  if (!isCompleteLandmark(saloon)) return null;
  const { w, h } = rotatedSize(saloon!);
  return {
    x: (saloon!.gx + w / 2) * TILE + 18,
    y: (saloon!.gy + h) * TILE + 6,
  };
}
