/**
 * Caravan arrival staging — WES-108 site park + pathing.
 *
 * Ready lure → off-screen caravan → path to **building site** (roads if any,
 * never through buildings) → park **on site** → construct → park **behind**.
 * Caravan Pad is deferred — not required to start arrival.
 *
 * Upgrades never use this beat. Passers-by never use this beat.
 */

import type { DoorSide } from "../data/doorFacing";
import { isLureSiteBuilding } from "../data/lureRecipes";
import { TILE } from "../data/townGrid";
import type { Rotation } from "../data/buildings";
import { getTownPeriod } from "./townTime";
import {
  buildTownWalkGrid,
  caravanOffscreenWorld,
  entryApproachTile,
  findTownPath,
  pathToWorldPoints,
  pickEntrySideForSite,
  siteParkTile,
  behindParkTile,
  tileWorldCenter,
  type PathTile,
  type TownPathingPlacement,
  type TownPathingRoad,
} from "./townPathing";

/** Legacy A/B pad policy — kept for DEBUG / old saves; not a WES-108 gate. */
export type CaravanPolicy = "A" | "B";
export const DEFAULT_CARAVAN_POLICY: CaravanPolicy = "A";

/** Persisted arrival — path to site; resume across Town leave/re-enter. */
export interface LureArrivalSave {
  placementId: number;
  recipeId: string;
  /** Wall-clock when the caravan cue started. */
  startedAtMs: number;
  /** Approach edge for off-screen entry. */
  entrySide: DoorSide;
  /** Tile path from edge approach → site park (inclusive). */
  path: PathTile[];
  /**
   * When true, Night held the team after reaching the site.
   * Day clears this and starts construct (park + sleep, build at Day).
   */
  holdForDay?: boolean;
  /** True once the caravan reached the site park tile. */
  reachedSite?: boolean;
  /**
   * @deprecated Pad deferred (WES-108). Optional for old-save migration only.
   */
  padPlacementId?: number;
}

/**
 * Idle caravan parked on site during construct, or behind after finish.
 * Survives after arrival clears so the wagon stays visible.
 */
export interface CaravanParkSave {
  placementId: number;
  recipeId: string;
  /** "hidden": no free space off-road, so the wagon is not drawn. */
  mode: "on_site" | "moving_behind" | "behind" | "hidden";
  parkGx: number;
  parkGy: number;
  /** Behind target (set when mode leaves on_site). */
  behindGx?: number;
  behindGy?: number;
  /** Wall-clock when behind move started. */
  moveStartedAtMs?: number;
}

/** Watchable approach — ~12–16s inside the 10–20s design window. */
export const ARRIVAL_ENTER_MS = 14000;
/** Brief settle on the lot before construct / Night hold. */
export const ARRIVAL_SITE_SETTLE_MS = 1200;
export const ARRIVAL_TOTAL_MS = ARRIVAL_ENTER_MS + ARRIVAL_SITE_SETTLE_MS;

/** Behind-park roll duration after OPEN. */
export const BEHIND_MOVE_MS = 3200;

export type ArrivalVisualBeat =
  | "enter"
  | "park_site"
  | "hold_night"
  | "done";

export function isCaravanPolicy(raw: unknown): raw is CaravanPolicy {
  return raw === "A" || raw === "B";
}

export function normalizeCaravanPolicy(raw: unknown): CaravanPolicy {
  return isCaravanPolicy(raw) ? raw : DEFAULT_CARAVAN_POLICY;
}

export function caravanPolicyLabel(policy: CaravanPolicy): string {
  return policy === "A"
    ? "A · soft + pad after Campfire (legacy)"
    : "B · hard + pad after first stake (legacy)";
}

/** @deprecated Pad deferred — kept so old copy compiles; unused as a gate. */
export const PAD_NEEDED_HINT =
  "They need a place to park the wagon first.";

/** @deprecated Pad deferred. */
export const PAD_HARD_BLOCK_HINT =
  "You need a Caravan Pad first. The wagon needs somewhere to stop.";

export function arrivalElapsedMs(
  arrival: LureArrivalSave,
  nowMs: number = Date.now(),
): number {
  return Math.max(0, nowMs - arrival.startedAtMs);
}

/**
 * Visual beat from wall-clock + site reach + Night hold.
 * Construct starts only after `done` (and not at Night).
 */
export function arrivalVisualBeat(
  arrival: LureArrivalSave,
  nowMs: number = Date.now(),
): ArrivalVisualBeat {
  if (arrival.holdForDay) return "hold_night";
  const t = arrivalElapsedMs(arrival, nowMs);
  if (t < ARRIVAL_ENTER_MS) return "enter";
  // Reached site (or enter window elapsed) — settle on lot
  if (t < ARRIVAL_TOTAL_MS) {
    if (getTownPeriod(nowMs) === "night") return "hold_night";
    return "park_site";
  }
  if (getTownPeriod(nowMs) === "night") return "hold_night";
  return "done";
}

/** 0..1 progress along the enter path (or 1 when parked). */
export function arrivalSegmentProgress(
  arrival: LureArrivalSave,
  nowMs: number = Date.now(),
): { beat: ArrivalVisualBeat; t: number } {
  const beat = arrivalVisualBeat(arrival, nowMs);
  const elapsed = arrivalElapsedMs(arrival, nowMs);
  if (beat === "enter") {
    return { beat, t: Math.min(1, elapsed / ARRIVAL_ENTER_MS) };
  }
  return { beat, t: 1 };
}

/** World position along a polyline at normalized t (0..1). */
export function pointAlongPolyline(
  points: Array<{ x: number; y: number }>,
  t: number,
): { x: number; y: number } {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return { ...points[0]! };
  const u = Math.max(0, Math.min(1, t));
  // Equal segment time
  const segs = points.length - 1;
  const f = u * segs;
  const i = Math.min(segs - 1, Math.floor(f));
  const local = f - i;
  const a = points[i]!;
  const b = points[i + 1]!;
  return {
    x: a.x + (b.x - a.x) * local,
    y: a.y + (b.y - a.y) * local,
  };
}

/** Build entry polyline: off-screen → path tile centers → site park. */
export function arrivalWorldPolyline(
  arrival: LureArrivalSave,
  tileSize: number = TILE,
): Array<{ x: number; y: number }> {
  const path = arrival.path ?? [];
  if (path.length === 0) return [];
  const approach = path[0]!;
  const off = caravanOffscreenWorld(arrival.entrySide, approach, tileSize);
  const mid = pathToWorldPoints(path, tileSize);
  return [off, ...mid];
}

/** Site footprint center — park-on-lot world point. */
export function siteParkWorld(
  gx: number,
  gy: number,
  w: number,
  h: number,
  tileSize: number = TILE,
): { x: number; y: number } {
  return {
    x: (gx + w / 2) * tileSize,
    y: (gy + h / 2) * tileSize,
  };
}

/** @deprecated Prefer siteParkWorld — kept for worker south-edge stand. */
export function siteWorkerWorld(
  gx: number,
  gy: number,
  w: number,
  h: number,
  tileSize: number = TILE,
): { x: number; y: number } {
  return {
    x: (gx + w / 2) * tileSize,
    y: (gy + h) * tileSize + 6,
  };
}

/** @deprecated Pad deferred. */
export function padWorldCenter(
  gx: number,
  gy: number,
  w: number,
  h: number,
  tileSize: number = TILE,
): { x: number; y: number } {
  return siteParkWorld(gx, gy, w, h, tileSize);
}

/** @deprecated Pad deferred — entry side comes from site approach. */
export function entrySideForPadRotation(rotation: Rotation): DoorSide {
  // Catalog south → pad door face (legacy)
  const r = rotation;
  if (r === 90) return "west";
  if (r === 180) return "north";
  if (r === 270) return "east";
  return "south";
}

export function hasAnyOpsSiteStaked(
  placements: ReadonlyArray<{ buildingId: string; phase?: string }>,
): boolean {
  return placements.some((p) => isLureSiteBuilding(p.buildingId as never));
}

export function lerp2(
  a: { x: number; y: number },
  b: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  const u = Math.max(0, Math.min(1, t));
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
  };
}

/**
 * Compute a road-prefer path from map edge → site park for a new arrival.
 */
export function planArrivalPath(
  site: TownPathingPlacement,
  placements: readonly TownPathingPlacement[],
  roads: readonly TownPathingRoad[],
): { entrySide: DoorSide; path: PathTile[] } | null {
  const entrySide = pickEntrySideForSite(site);
  const grid = buildTownWalkGrid(placements, roads, {
    allowPlacementId: site.id,
  });
  const goal = siteParkTile(site, grid.blocked);
  const start = entryApproachTile(site, entrySide, grid.blocked);
  const path = findTownPath(
    grid.blocked,
    grid.road,
    grid.hasAnyRoad,
    start,
    goal,
  );
  // No start→goal shortcut: polyline lerp would clip through buildings.
  // beginLureArrival surfaces “No clear path…” when this returns null.
  if (!path || path.length === 0) return null;
  return { entrySide, path };
}

/** Resolve behind-park tile for a finished building. */
export function planBehindPark(
  site: TownPathingPlacement,
  placements: readonly TownPathingPlacement[],
  roads: readonly TownPathingRoad[],
): PathTile | null {
  // Block finished building itself when searching rear
  const grid = buildTownWalkGrid(placements, roads);
  return behindParkTile(site, grid.blocked, grid.road);
}

export function caravanParkWorld(
  park: CaravanParkSave,
  tileSize: number = TILE,
): { x: number; y: number } {
  if (
    park.mode === "moving_behind" &&
    park.behindGx != null &&
    park.behindGy != null &&
    park.moveStartedAtMs != null
  ) {
    const t = Math.min(
      1,
      Math.max(0, (Date.now() - park.moveStartedAtMs) / BEHIND_MOVE_MS),
    );
    const from = tileWorldCenter(park.parkGx, park.parkGy, tileSize);
    const to = tileWorldCenter(park.behindGx, park.behindGy, tileSize);
    return lerp2(from, to, t);
  }
  if (park.mode === "behind" && park.behindGx != null && park.behindGy != null) {
    return tileWorldCenter(park.behindGx, park.behindGy, tileSize);
  }
  return tileWorldCenter(park.parkGx, park.parkGy, tileSize);
}

export function normalizeArrivalPath(raw: unknown): PathTile[] {
  if (!Array.isArray(raw)) return [];
  const out: PathTile[] = [];
  for (const p of raw) {
    if (
      p &&
      typeof p === "object" &&
      typeof (p as PathTile).gx === "number" &&
      typeof (p as PathTile).gy === "number"
    ) {
      out.push({ gx: (p as PathTile).gx, gy: (p as PathTile).gy });
    }
  }
  return out;
}
