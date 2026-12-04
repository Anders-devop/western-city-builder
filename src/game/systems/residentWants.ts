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

export type ResidentWantsSave = {
  barkeeper?: ResidentWantState;
};

/** Path B mat tax — small porch lantern kit. */
export const PORCH_LANTERN_TAX: Partial<Inventory> = {
  wood: 2,
  scrap: 1,
};

/** Layout want: civic must be within this Chebyshev distance of Saloon. */
export const WANT_LAYOUT_RADIUS = 2;

/** Preferred civic for the barkeeper want (catalog-ready). */
export const WANT_LAYOUT_BUILDING: BuildingId = "well";

/** Fallback if Well somehow unavailable — still layout-readable. */
export const WANT_LAYOUT_FALLBACK: BuildingId = "campfire";

export function defaultResidentWants(): ResidentWantsSave {
  return {};
}

export function normalizeResidentWants(raw: unknown): ResidentWantsSave {
  if (!raw || typeof raw !== "object") return defaultResidentWants();
  const bag = raw as ResidentWantsSave;
  const b = bag.barkeeper;
  if (!b || typeof b !== "object") return {};
  const status = normalizeStatus(b.status);
  if (!status) return {};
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
  return { barkeeper: next };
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
    return "No well yet — ask Mae to plant a Town Well nearby.";
  }
  const dist = footprintChebyshev(saloon!, well!);
  if (dist > WANT_LAYOUT_RADIUS) {
    return `Well still too far (${dist} tiles — need ≤${WANT_LAYOUT_RADIUS}).`;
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
