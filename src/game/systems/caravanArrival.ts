/**
 * Caravan arrival staging — pad gate + timed off-screen → park → walk beat.
 *
 * Policy A (default): pad after Campfire; soft Mae nudge while construct waits.
 * Policy B: pad after first ops site stake; hard construct gate until pad
 * (stake still allowed — otherwise pad unlock deadlocks).
 *
 * Upgrades never use this beat. Passers-by never use this beat.
 */

import {
  doorSideForRotation,
  type DoorSide,
} from "../data/doorFacing";
import { isLureSiteBuilding } from "../data/lureRecipes";
import { MAP_H, MAP_W, TILE } from "../data/townGrid";
import type { Rotation } from "../data/buildings";
import { getTownPeriod } from "./townTime";

/** A = soft + early pad · B = hard + late pad. */
export type CaravanPolicy = "A" | "B";

export const DEFAULT_CARAVAN_POLICY: CaravanPolicy = "A";

/** Persisted arrival event — resume safely across Town leave/re-enter. */
export interface LureArrivalSave {
  placementId: number;
  recipeId: string;
  padPlacementId: number;
  /** Wall-clock when the caravan cue started. */
  startedAtMs: number;
  /** Approach edge (pad hitch / door face). */
  entrySide: DoorSide;
  /**
   * When true, Night held the citizen at the pad after park/dismount.
   * Day clears this and rebases `startedAtMs` so the pad→site walk plays.
   */
  holdForDay?: boolean;
}

/** Watchable beat lengths — total ~12.5s inside the 10–20s design window. */
export const ARRIVAL_ENTER_MS = 5500;
export const ARRIVAL_PARK_MS = 1500;
export const ARRIVAL_DISMOUNT_MS = 1000;
export const ARRIVAL_WALK_MS = 4500;

/** Enter + park + dismount — walk starts after this. */
export const ARRIVAL_PRE_WALK_MS =
  ARRIVAL_ENTER_MS + ARRIVAL_PARK_MS + ARRIVAL_DISMOUNT_MS;

export const ARRIVAL_TOTAL_MS = ARRIVAL_PRE_WALK_MS + ARRIVAL_WALK_MS;

export type ArrivalVisualBeat =
  | "enter"
  | "park"
  | "dismount"
  | "walk"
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
    ? "A · soft + pad after Campfire"
    : "B · hard + pad after first stake";
}

/** Mae / toast when a lure is ready but the pad is missing. */
export const PAD_NEEDED_HINT =
  "They'll need a place to park the team first.";

/** Strong construct-gate copy under policy B before the pad exists. */
export const PAD_HARD_BLOCK_HINT =
  "No pad yet — they won't start until the team has a hitch.";

export function arrivalElapsedMs(
  arrival: LureArrivalSave,
  nowMs: number = Date.now(),
): number {
  return Math.max(0, nowMs - arrival.startedAtMs);
}

/**
 * Which visual beat the arrival is in (wall-clock).
 * Night hold: after park+dismount (no pad→site walk at Night).
 * Day release rebases so walk plays, then construct.
 */
export function arrivalVisualBeat(
  arrival: LureArrivalSave,
  nowMs: number = Date.now(),
): ArrivalVisualBeat {
  // Parked overnight — stay on pad until tick rebases for Day walk
  if (arrival.holdForDay) {
    return "hold_night";
  }
  const t = arrivalElapsedMs(arrival, nowMs);
  if (t < ARRIVAL_ENTER_MS) return "enter";
  if (t < ARRIVAL_ENTER_MS + ARRIVAL_PARK_MS) return "park";
  if (t < ARRIVAL_PRE_WALK_MS) return "dismount";
  // Past dismount: Night parks here (no walk / no construct teleport)
  if (getTownPeriod(nowMs) === "night") return "hold_night";
  if (t < ARRIVAL_TOTAL_MS) return "walk";
  return "done";
}

/** 0..1 progress within the current enter/walk tween window. */
export function arrivalSegmentProgress(
  arrival: LureArrivalSave,
  nowMs: number = Date.now(),
): { beat: ArrivalVisualBeat; t: number } {
  const beat = arrivalVisualBeat(arrival, nowMs);
  const elapsed = arrivalElapsedMs(arrival, nowMs);
  if (beat === "enter") {
    return { beat, t: Math.min(1, elapsed / ARRIVAL_ENTER_MS) };
  }
  if (beat === "walk") {
    return {
      beat,
      t: Math.min(1, (elapsed - ARRIVAL_PRE_WALK_MS) / ARRIVAL_WALK_MS),
    };
  }
  return { beat, t: 1 };
}

/** World park point — center of the pad footprint. */
export function padWorldCenter(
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

/** Off-screen start for the caravan, approaching the pad hitch side. */
export function caravanEntryWorld(
  padCx: number,
  padCy: number,
  entrySide: DoorSide,
  tileSize: number = TILE,
): { x: number; y: number } {
  const margin = tileSize * 1.4;
  switch (entrySide) {
    case "north":
      return { x: padCx, y: -margin };
    case "south":
      return { x: padCx, y: MAP_H * tileSize + margin };
    case "west":
      return { x: -margin, y: padCy };
    case "east":
      return { x: MAP_W * tileSize + margin, y: padCy };
  }
}

/** Site south-edge worker stand (matches TownScene.spawnConstructionWorkers). */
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

export function entrySideForPadRotation(rotation: Rotation): DoorSide {
  return doorSideForRotation(rotation);
}

/** True when any ops / dwelling lure site has been planted (policy B unlock). */
export function hasAnyOpsSiteStaked(
  placements: ReadonlyArray<{ buildingId: string; phase?: string }>,
): boolean {
  return placements.some((p) => isLureSiteBuilding(p.buildingId as never));
}

/**
 * Linear lerp helper for resume-safe caravan / walk positions.
 */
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
