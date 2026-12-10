/**
 * Immigrant wants v1 — one settled barkeeper, one layout condition.
 * DC2 Georama: Ask → Well near Saloon → porch lantern payoff.
 */

import { BUILDINGS, SCENERY, type BuildingId } from "../data/buildings";
import { RESERVED_PORTALS, footprintTiles } from "../data/townGrid";
import { doorWorldMark, type DoorSide } from "../data/doorFacing";
import {
  BARKEEPER_WANT_ID,
  CAL_WANT_ID,
  RUST_WANT_ID,
  wantById,
  type WantDef,
} from "../data/wants";
import type { Inventory } from "../data/materials";
import type { PlacedBuilding } from "../GameState";

export { BARKEEPER_WANT_ID, CAL_WANT_ID, RUST_WANT_ID };

/** Road tiles are just positions for want checks. */
export interface WantRoadTile {
  gx: number;
  gy: number;
}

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
  /** Table-only wants (data/wants.ts), keyed by want id. */
  extra?: Record<string, ExtraWantState>;
};

export interface ExtraWantState {
  status: ResidentWantStatus;
  rewarded?: boolean;
}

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
export const RUST_WANT_LAYOUT_BUILDING: BuildingId = "campfire";
export const RUST_WANT_LAYOUT_RADIUS = 2;

/** Cal soft multi-want — Well within 2 of Cal cabin (Neighbors deepen). */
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
  const ex = bag.extra;
  if (ex && typeof ex === "object") {
    const extra: Record<string, ExtraWantState> = {};
    for (const [id, v] of Object.entries(ex)) {
      // Unknown ids (removed from the table) are dropped.
      if (!wantById(id) || !v || typeof v !== "object") continue;
      const status = normalizeStatus((v as ExtraWantState).status);
      if (!status) continue;
      extra[id] = { status };
      if ((v as ExtraWantState).rewarded) extra[id]!.rewarded = true;
    }
    if (Object.keys(extra).length) out.extra = extra;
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
  return isWantMet(wantById(RUST_WANT_ID)!, { placements, roads: [] });
}

export function rustWantZoneTiles(
  placements: PlacedBuilding[],
): Array<{ gx: number; gy: number }> {
  return wantZoneTilesFor(wantById(RUST_WANT_ID)!, { placements, roads: [] });
}

/** Cal want: Well within radius of finished Cal cabin. */
export function isCalWellLayoutMet(placements: PlacedBuilding[]): boolean {
  return isWantMet(wantById(CAL_WANT_ID)!, { placements, roads: [] });
}

export function calWantZoneTiles(
  placements: PlacedBuilding[],
): Array<{ gx: number; gy: number }> {
  return wantZoneTilesFor(wantById(CAL_WANT_ID)!, { placements, roads: [] });
}

/** Human-readable shortage for Cal Ask Board. */
export function calLayoutShortage(placements: PlacedBuilding[]): string {
  const cabin = placements.find((p) => p.buildingId === "cals_cabin");
  if (!isCompleteLandmark(cabin)) {
    return "Cal's cabin isn't finished yet.";
  }
  const well = placements.find((p) => p.buildingId === "well");
  if (!isCompleteLandmark(well)) {
    return "There's no well yet. Build a Town Well near Cal's porch.";
  }
  const dist = footprintChebyshev(cabin!, well!);
  const radius = 2;
  if (dist > radius) {
    return `The well is too far away (${dist} tiles; it must be within ${radius}).`;
  }
  return "";
}

// ── Data-driven evaluation (D10) ─────────────────────────────────────

export interface WantSceneryTile extends WantRoadTile {
  /** Scenery id, e.g. "scenery_tree". */
  id: string;
}

export interface WantWorld {
  placements: PlacedBuilding[];
  /** Real road tiles only (never scenery). */
  roads: readonly WantRoadTile[];
  scenery?: readonly WantSceneryTile[];
  /** Story beat 3: the rider's map has been picked up. */
  riderMapFound?: boolean;
}

function firstComplete(
  placements: PlacedBuilding[],
  id: BuildingId,
): PlacedBuilding | undefined {
  const p = placements.find((x) => x.buildingId === id);
  return isCompleteLandmark(p) ? p : undefined;
}

function tilesOf(p: PlacedBuilding): Array<{ gx: number; gy: number }> {
  const { w, h } = rotatedSize(p);
  return footprintTiles(p.gx, p.gy, w, h);
}

/** Nearest finished building among `ids` to the anchor, or null. */
function nearestComplete(
  placements: PlacedBuilding[],
  anchor: PlacedBuilding,
  ids: readonly BuildingId[],
): { b: PlacedBuilding; dist: number } | null {
  let best: { b: PlacedBuilding; dist: number } | null = null;
  for (const id of ids) {
    for (const p of placements) {
      if (p.buildingId !== id || !isCompleteLandmark(p)) continue;
      const dist = footprintChebyshev(anchor, p);
      if (!best || dist < best.dist) best = { b: p, dist };
    }
  }
  return best;
}

function gateDistance(p: PlacedBuilding): number {
  const gate = RESERVED_PORTALS[1]!; // Cave
  let best = Infinity;
  for (const t of tilesOf(p)) {
    best = Math.min(best, chebyshev(t.gx, t.gy, gate.gx, gate.gy));
  }
  return best;
}

/** Empty string = condition met; otherwise a short human reason. */
export function wantShortage(def: WantDef, world: WantWorld): string {
  const c = def.condition;
  const name = (id: BuildingId): string => BUILDINGS[id].name;
  switch (c.type) {
    case "civic_near": {
      const anchor = firstComplete(world.placements, c.anchor);
      if (!anchor) return `${name(c.anchor)} isn't finished yet.`;
      const near = nearestComplete(world.placements, anchor, c.targets);
      if (!near) return `There's no ${name(c.targets[0]!)} yet.`;
      if (near.dist > c.radius) {
        return `It's too far away (${near.dist} tiles; it must be within ${c.radius}).`;
      }
      return "";
    }
    case "building_tier": {
      const anchor = firstComplete(world.placements, c.anchor);
      if (!anchor) return `${name(c.anchor)} isn't finished yet.`;
      return anchor.tier === 2 ? "" : `${name(c.anchor)} isn't upgraded yet.`;
    }
    case "road_adjacent": {
      const anchor = firstComplete(world.placements, c.anchor);
      if (!anchor) return `${name(c.anchor)} isn't finished yet.`;
      const mine = tilesOf(anchor);
      const touching = world.roads.some((r) =>
        mine.some((t) => chebyshev(t.gx, t.gy, r.gx, r.gy) <= 1),
      );
      return touching ? "" : "No road touches it yet.";
    }
    case "scenery_near": {
      const anchor = firstComplete(world.placements, c.anchor);
      if (!anchor) return `${name(c.anchor)} isn't finished yet.`;
      const mine = tilesOf(anchor);
      const label = SCENERY[c.scenery].name.toLowerCase();
      const dists = (world.scenery ?? [])
        .filter((s) => s.id === c.scenery)
        .map((s) =>
          Math.min(...mine.map((t) => chebyshev(t.gx, t.gy, s.gx, s.gy))),
        );
      if (dists.length === 0) return `There's no ${label} yet.`;
      const best = Math.min(...dists);
      return best <= c.radius
        ? ""
        : `The ${label} is too far away (${best} tiles; it must be within ${c.radius}).`;
    }
    case "near_cave_gate": {
      const target = firstComplete(world.placements, c.target);
      if (!target) return `There's no ${name(c.target)} yet.`;
      const d = gateDistance(target);
      return d <= c.radius
        ? ""
        : `It's too far from the Cave gate (${d} tiles; it must be within ${c.radius}).`;
    }
    case "rider_map":
      return world.riderMapFound ? "" : "You haven't found the rider's map yet.";
    case "building_built":
      return firstComplete(world.placements, c.building)
        ? ""
        : `There's no ${name(c.building)} yet.`;
    case "scenery_placed": {
      const has = (world.scenery ?? []).some((s) => s.id === c.scenery);
      return has ? "" : `There's no ${SCENERY[c.scenery].name.toLowerCase()} yet.`;
    }
  }
}

export function isWantMet(def: WantDef, world: WantWorld): boolean {
  return wantShortage(def, world) === "";
}

/** Whether the resident's anchor exists, i.e. the want can be shown at all. */
export function wantAnchorReady(def: WantDef, world: WantWorld): boolean {
  const c = def.condition;
  if (
    c.type === "near_cave_gate" ||
    c.type === "rider_map" ||
    c.type === "building_built" ||
    c.type === "scenery_placed"
  )
    return true;
  return !!firstComplete(world.placements, c.anchor);
}

/**
 * Soft ring of tiles to glow in Build mode (outline only, no text).
 * civic_near / road_adjacent: ring around the anchor.
 * near_cave_gate: ring around the Cave gate tile.
 */
export function wantZoneTilesFor(
  def: WantDef,
  world: WantWorld,
): Array<{ gx: number; gy: number }> {
  const c = def.condition;
  if (c.type === "near_cave_gate") {
    const gate = RESERVED_PORTALS[1]!;
    const out: Array<{ gx: number; gy: number }> = [];
    for (let dy = -c.radius; dy <= c.radius; dy++) {
      for (let dx = -c.radius; dx <= c.radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== c.radius) continue;
        out.push({ gx: gate.gx + dx, gy: gate.gy + dy });
      }
    }
    return out;
  }
  // No place to glow: anywhere in town counts
  if (c.type === "rider_map" || c.type === "building_built" || c.type === "scenery_placed")
    return [];
  const anchor = firstComplete(world.placements, c.anchor);
  if (!anchor) return [];
  return layoutWantRingTiles(
    anchor,
    c.type === "civic_near" || c.type === "scenery_near" ? c.radius : 1,
  );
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
 * Porch lantern world position — mounted on the Saloon's wall beside the door
 * (follows rotation). Centre sits on the wall face, not out on the street.
 * Prop only (no collider / catalog row).
 */
/** Which face of the Saloon the porch lantern hangs on (its door side). */
export function porchLanternSide(placements: PlacedBuilding[]): DoorSide | null {
  const saloon = placements.find((p) => p.buildingId === "saloon");
  if (!isCompleteLandmark(saloon)) return null;
  const { w, h } = rotatedSize(saloon!);
  return doorWorldMark(saloon!.gx, saloon!.gy, w, h, saloon!.rotation).side;
}

export function porchLanternWorldPos(
  placements: PlacedBuilding[],
): { x: number; y: number } | null {
  const saloon = placements.find((p) => p.buildingId === "saloon");
  if (!isCompleteLandmark(saloon)) return null;
  const { w, h } = rotatedSize(saloon!);
  const door = doorWorldMark(saloon!.gx, saloon!.gy, w, h, saloon!.rotation);
  const along = 22;
  switch (door.side) {
    case "south":
      return { x: door.x + along, y: door.y - 14 };
    case "north":
      return { x: door.x + along, y: door.y + 14 };
    case "east":
      return { x: door.x - 14, y: door.y + along };
    case "west":
      return { x: door.x + 14, y: door.y + along };
  }
}
