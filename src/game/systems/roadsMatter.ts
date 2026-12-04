/**
 * Roads matter — soft plaza payoff when finished landmarks share a road network.
 * Spec: docs/design/wes-roads-matter-kickoff.md
 * Soft tip + once-per-period comfort heal only — no plaza editor, no hard gates.
 */

import {
  BUILDINGS,
  rotatedFootprint,
  type BuildingId,
} from "../data/buildings";
import { footprintTiles, inBounds } from "../data/townGrid";
import type { PlacedBuilding, PlacedRoad } from "../GameState";
import { GameState } from "../GameState";
import { getTownCycleIndex, getTownPeriod } from "./townTime";

/** Soft comfort heal when roads link landmarks — same size as smith Edge. */
export const ROADS_COMFORT_HEAL = 5;

/** Outdoor / Board tip when a linked pair exists. */
export const ROADS_TIP_DEFAULT =
  "Roads tying the fire to the Saloon — town breathes easier.";

/** Toast when the once-per-period comfort heal lands. */
export const ROADS_HEAL_TOAST = "Road dust settles — feel steadier";

/** Landmarks that can join the soft road-network payoff. */
export const ROADS_MATTER_LANDMARKS: readonly BuildingId[] = [
  "campfire",
  "saloon",
  "workshop",
  "trading_post",
  "maes_hut",
  "well",
  "stash",
  "rusts_cabin",
  "cals_cabin",
  "veras_cabin",
];

const OPS_OR_DWELL: ReadonlySet<BuildingId> = new Set([
  "saloon",
  "workshop",
  "trading_post",
  "maes_hut",
  "well",
  "stash",
  "rusts_cabin",
  "cals_cabin",
  "veras_cabin",
]);

const ORTHO: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function currentRoadsStamp(nowMs = Date.now()): string {
  return `${getTownCycleIndex(nowMs)}:${getTownPeriod(nowMs)}`;
}

export function canRoadsComfortThisPeriod(): boolean {
  return (
    GameState.data.interiorVerbs.lastRoadsComfortStamp !== currentRoadsStamp()
  );
}

export function canRoadsTipThisPeriod(): boolean {
  return (
    GameState.data.interiorVerbs.lastRoadsTipStamp !== currentRoadsStamp()
  );
}

export function markRoadsComfortUsed(): void {
  GameState.data.interiorVerbs.lastRoadsComfortStamp = currentRoadsStamp();
  GameState.save();
}

export function markRoadsTipUsed(): void {
  GameState.data.interiorVerbs.lastRoadsTipStamp = currentRoadsStamp();
  GameState.save();
}

function isComplete(p: PlacedBuilding): boolean {
  return (p.phase ?? "complete") === "complete";
}

function cellKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

/** Short Mae voice names — never freaking world labels. */
export function roadsMatterPrettyName(id: BuildingId): string {
  switch (id) {
    case "campfire":
      return "the fire";
    case "saloon":
      return "the Saloon";
    case "workshop":
      return "the Workshop";
    case "trading_post":
      return "the Trading Post";
    case "maes_hut":
      return "my hut";
    case "well":
      return "the Well";
    case "stash":
      return "the Stash";
    case "rusts_cabin":
      return "Rust's cabin";
    case "cals_cabin":
      return "Cal's cabin";
    case "veras_cabin":
      return "Vera's cabin";
    default:
      return id;
  }
}

export interface RoadsLinkResult {
  linked: boolean;
  /** Prefer campfire↔ops when present; else any qualifying pair. */
  pair: [BuildingId, BuildingId] | null;
  maeLine: string | null;
}

/**
 * Road-only 4-neighbor flood-fill. A finished landmark is on-network when any
 * footprint tile is orthogonally adjacent to a road cell (not occupying it).
 * Soft goal: Campfire linked to any ops/dwelling, OR any two ops/dwellings.
 */
export function roadsLinkLandmarks(
  placements: readonly PlacedBuilding[],
  roads: readonly PlacedRoad[],
): RoadsLinkResult {
  if (roads.length === 0) {
    return { linked: false, pair: null, maeLine: null };
  }

  const roadSet = new Set<string>();
  for (const r of roads) {
    if (inBounds(r.gx, r.gy)) roadSet.add(cellKey(r.gx, r.gy));
  }
  if (roadSet.size === 0) {
    return { linked: false, pair: null, maeLine: null };
  }

  // Component id per road cell
  const component = new Map<string, number>();
  let nextComp = 0;
  for (const start of roadSet) {
    if (component.has(start)) continue;
    const id = nextComp++;
    const queue = [start];
    component.set(start, id);
    while (queue.length > 0) {
      const cur = queue.pop()!;
      const [cx, cy] = cur.split(",").map(Number) as [number, number];
      for (const [dx, dy] of ORTHO) {
        const nk = cellKey(cx + dx, cy + dy);
        if (!roadSet.has(nk) || component.has(nk)) continue;
        component.set(nk, id);
        queue.push(nk);
      }
    }
  }

  type OnNet = { id: BuildingId; comps: Set<number> };
  const onNetwork: OnNet[] = [];

  for (const p of placements) {
    if (!isComplete(p)) continue;
    if (!ROADS_MATTER_LANDMARKS.includes(p.buildingId)) continue;
    const def = BUILDINGS[p.buildingId];
    if (!def) continue;
    const { w, h } = rotatedFootprint(def.footprint, p.rotation);
    const tiles = footprintTiles(p.gx, p.gy, w, h);
    const comps = new Set<number>();
    for (const t of tiles) {
      for (const [dx, dy] of ORTHO) {
        const nk = cellKey(t.gx + dx, t.gy + dy);
        const cid = component.get(nk);
        if (cid !== undefined) comps.add(cid);
      }
    }
    if (comps.size > 0) {
      onNetwork.push({ id: p.buildingId, comps });
    }
  }

  if (onNetwork.length < 2) {
    return { linked: false, pair: null, maeLine: null };
  }

  // Prefer Campfire ↔ any ops/dwelling on a shared component
  const fire = onNetwork.find((n) => n.id === "campfire");
  if (fire) {
    for (const other of onNetwork) {
      if (other.id === "campfire") continue;
      if (!OPS_OR_DWELL.has(other.id)) continue;
      if (sharesComponent(fire.comps, other.comps)) {
        return makeResult(fire.id, other.id);
      }
    }
  }

  // Else any two ops/dwellings sharing a component
  for (let i = 0; i < onNetwork.length; i++) {
    const a = onNetwork[i]!;
    if (!OPS_OR_DWELL.has(a.id)) continue;
    for (let j = i + 1; j < onNetwork.length; j++) {
      const b = onNetwork[j]!;
      if (!OPS_OR_DWELL.has(b.id)) continue;
      if (sharesComponent(a.comps, b.comps)) {
        return makeResult(a.id, b.id);
      }
    }
  }

  return { linked: false, pair: null, maeLine: null };
}

function sharesComponent(a: Set<number>, b: Set<number>): boolean {
  for (const c of a) {
    if (b.has(c)) return true;
  }
  return false;
}

function makeResult(a: BuildingId, b: BuildingId): RoadsLinkResult {
  const pair: [BuildingId, BuildingId] = [a, b];
  const maeLine = maeLineForPair(a, b);
  return { linked: true, pair, maeLine };
}

/** Mae rhyme naming the linked pair. */
export function maeLineForPair(a: BuildingId, b: BuildingId): string {
  const left = roadsMatterPrettyName(a);
  const right = roadsMatterPrettyName(b);
  // Prefer the kickoff Campfire→Saloon rhyme when that pair lands
  if (
    (a === "campfire" && b === "saloon") ||
    (a === "saloon" && b === "campfire")
  ) {
    return ROADS_TIP_DEFAULT;
  }
  return `Road runs from ${left} to ${right} — town breathes easier.`;
}

export interface RoadsPayoffResult {
  linked: boolean;
  pair: [BuildingId, BuildingId] | null;
  tipToast: string | null;
  healToast: string | null;
  healed: number;
}

/**
 * On Town enter / period change: if landmarks share a road component,
 * optional once-per-period Mae tip + +5 HP comfort (clamped).
 */
export function tryRoadsMatterPayoff(opts?: {
  tip?: boolean;
  heal?: boolean;
}): RoadsPayoffResult {
  const tip = opts?.tip !== false;
  const heal = opts?.heal !== false;
  const link = roadsLinkLandmarks(
    GameState.data.placements,
    GameState.data.roads,
  );
  if (!link.linked) {
    return {
      linked: false,
      pair: null,
      tipToast: null,
      healToast: null,
      healed: 0,
    };
  }

  let tipToast: string | null = null;
  if (tip && canRoadsTipThisPeriod()) {
    tipToast = link.maeLine ?? ROADS_TIP_DEFAULT;
    markRoadsTipUsed();
  }

  let healToast: string | null = null;
  let healed = 0;
  if (heal && canRoadsComfortThisPeriod()) {
    const { hp, maxHp } = GameState.data;
    const room = Math.max(0, maxHp - hp);
    healed = Math.min(ROADS_COMFORT_HEAL, room);
    if (healed > 0) {
      GameState.data.hp = hp + healed;
    }
    // Stamp even at full HP so we don't re-toast every enter
    markRoadsComfortUsed();
    healToast = ROADS_HEAL_TOAST;
  }

  return {
    linked: true,
    pair: link.pair,
    tipToast,
    healToast,
    healed,
  };
}
