/**
 * WES-87 — Soft prosperity meter (Dark Cloud 2 Culture-dust rhyme).
 * Score is Board / toast only — never a permanent world HUD bar.
 */

import type { BuildingId } from "../data/buildings";
import {
  BARKEEPER_LURE,
  SCOUT_LURE,
  SMITH_LURE,
  TRADER_LURE,
} from "../data/lureRecipes";
import type { PlacedBuilding, PlacedRoad } from "../GameState";
import type { ResidentWantsSave } from "./residentWants";

/** Tune all soft points here — one file for director balance. */
export const PROSPERITY = {
  opsLandmark: 6,
  dwelling: 8,
  roadPerTile: 1,
  roadCap: 15,
  satisfiedWant: 8,
  paintedLandmark: 2,
  paintCap: 10,
  settledSpecialist: 3,
  specialistCap: 12,
} as const;

/** Ops landmarks that count toward Culture-dust feel. */
export const PROSPERITY_OPS: readonly BuildingId[] = [
  "saloon",
  "workshop",
  "trading_post",
  "watchtower",
  "well",
  "stash",
  "maes_hut",
];

/** Dwellings / player home. */
export const PROSPERITY_DWELLINGS: readonly BuildingId[] = [
  "rusts_cabin",
  "cals_cabin",
  "veras_cabin",
  "homestead",
];

/** Settled lure specialists (dwellings Rust/Cal are dwellings, not this list). */
export const PROSPERITY_SPECIALISTS: readonly string[] = [
  BARKEEPER_LURE.id,
  SMITH_LURE.id,
  TRADER_LURE.id,
  SCOUT_LURE.id,
];

export type ProsperityTierId =
  | "dust"
  | "stirring"
  | "settled"
  | "bustling"
  | "flourishing";

export interface ProsperityTier {
  id: ProsperityTierId;
  /** Mae voice — never a world meter label. */
  name: string;
  min: number;
  max: number;
}

export const PROSPERITY_TIERS: readonly ProsperityTier[] = [
  { id: "dust", name: "Dust", min: 0, max: 19 },
  { id: "stirring", name: "Stirring", min: 20, max: 39 },
  { id: "settled", name: "Settled", min: 40, max: 59 },
  { id: "bustling", name: "Bustling", min: 60, max: 79 },
  { id: "flourishing", name: "Flourishing", min: 80, max: 100 },
];

/** Thresholds that fire a one-shot outdoor toast when crossed upward. */
export const PROSPERITY_TOAST_THRESHOLDS = [20, 40, 60, 80] as const;

export interface ProsperitySnapshot {
  placements: PlacedBuilding[];
  roads: PlacedRoad[];
  settledSpecialists: string[];
  residentWants: ResidentWantsSave;
}

export interface ProsperityBreakdown {
  score: number;
  ops: number;
  dwellings: number;
  roads: number;
  wants: number;
  paint: number;
  specialists: number;
}

export interface ProsperitySave {
  /** Last computed soft score (0–100). Recompute is OK; kept for DEBUG. */
  score: number;
  /** Toast thresholds already fired (20 / 40 / 60 / 80). */
  toastedTiers: number[];
  /** Soft Settled unlock for Canyon slate ledger already applied. */
  stainTeaseDone?: boolean;
  /** Mae still owes one Board line about the slate soft-unlock. */
  stainTeasePending?: boolean;
}

export function defaultProsperity(): ProsperitySave {
  return { score: 0, toastedTiers: [] };
}

export function normalizeProsperity(raw: unknown): ProsperitySave {
  const base = defaultProsperity();
  if (!raw || typeof raw !== "object") return base;
  const p = raw as Partial<ProsperitySave>;
  const score =
    typeof p.score === "number" && Number.isFinite(p.score)
      ? clampScore(p.score)
      : 0;
  const toastedTiers: number[] = [];
  if (Array.isArray(p.toastedTiers)) {
    for (const t of p.toastedTiers) {
      if (
        typeof t === "number" &&
        (PROSPERITY_TOAST_THRESHOLDS as readonly number[]).includes(t) &&
        !toastedTiers.includes(t)
      ) {
        toastedTiers.push(t);
      }
    }
  }
  return {
    score,
    toastedTiers,
    stainTeaseDone: p.stainTeaseDone === true ? true : undefined,
    stainTeasePending: p.stainTeasePending === true ? true : undefined,
  };
}

export function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.floor(n)));
}

export function prosperityTier(score: number): ProsperityTier {
  const s = clampScore(score);
  for (let i = PROSPERITY_TIERS.length - 1; i >= 0; i--) {
    const tier = PROSPERITY_TIERS[i]!;
    if (s >= tier.min) return tier;
  }
  return PROSPERITY_TIERS[0]!;
}

function isComplete(placed: PlacedBuilding | undefined): boolean {
  if (!placed) return false;
  return (placed.phase ?? "complete") === "complete";
}

export function computeProsperity(
  snap: ProsperitySnapshot,
): ProsperityBreakdown {
  let ops = 0;
  for (const id of PROSPERITY_OPS) {
    const p = snap.placements.find((x) => x.buildingId === id);
    if (isComplete(p)) ops += PROSPERITY.opsLandmark;
  }

  let dwellings = 0;
  for (const id of PROSPERITY_DWELLINGS) {
    const p = snap.placements.find((x) => x.buildingId === id);
    if (isComplete(p)) dwellings += PROSPERITY.dwelling;
  }

  const roads = Math.min(
    PROSPERITY.roadCap,
    snap.roads.length * PROSPERITY.roadPerTile,
  );

  let wants = 0;
  if (snap.residentWants.barkeeper?.status === "satisfied") {
    wants += PROSPERITY.satisfiedWant;
  }
  if (snap.residentWants.rust?.status === "satisfied") {
    wants += PROSPERITY.satisfiedWant;
  }
  if (snap.residentWants.cal?.status === "satisfied") {
    wants += PROSPERITY.satisfiedWant;
  }

  let paintRaw = 0;
  for (const p of snap.placements) {
    if (!isComplete(p)) continue;
    if (!p.paintId) continue;
    paintRaw += PROSPERITY.paintedLandmark;
  }
  const paint = Math.min(PROSPERITY.paintCap, paintRaw);

  let specialistRaw = 0;
  for (const id of PROSPERITY_SPECIALISTS) {
    if (snap.settledSpecialists.includes(id)) {
      specialistRaw += PROSPERITY.settledSpecialist;
    }
  }
  const specialists = Math.min(PROSPERITY.specialistCap, specialistRaw);

  const score = clampScore(
    ops + dwellings + roads + wants + paint + specialists,
  );
  return { score, ops, dwellings, roads, wants, paint, specialists };
}

/** One-line vibe for Mae's town report (never sleep/overnight copy). */
export function prosperityVibeLine(tier: ProsperityTier): string {
  switch (tier.id) {
    case "dust":
      return "Yard's still mostly dirt — Dustwell's waiting on roofs and roads.";
    case "stirring":
      return "There's a stir in the dust — neighbors and paths are waking the place.";
    case "settled":
      return "Feels settled now — folks have spots to stand and paths to walk.";
    case "bustling":
      return "Bustling little yard — Dustwell's starting to hum like a real town.";
    case "flourishing":
      return "Flourishing — Dustwell looks lived-in and proud of itself.";
  }
}

export type ProsperityNudgeKind =
  | "roads"
  | "want"
  | "ops"
  | "dwelling"
  | "paint"
  | "none";

export interface ProsperityNudge {
  kind: ProsperityNudgeKind;
  line: string;
}

/**
 * One concrete shortfall nudge for Mae — roads / want / missing ops / paint.
 * Prefer actionable gaps over generic praise.
 */
export function prosperityNudge(snap: ProsperitySnapshot): ProsperityNudge {
  const missingOps = PROSPERITY_OPS.filter((id) => {
    const p = snap.placements.find((x) => x.buildingId === id);
    return !isComplete(p);
  });
  if (missingOps.length > 0) {
    const name = missingOps[0]!;
    const label =
      name === "maes_hut"
        ? "my hut"
        : name === "trading_post"
          ? "a Trading Post"
          : name === "watchtower"
            ? "a Watchtower"
            : `a ${prettyBuilding(name)}`;
    return {
      kind: "ops",
      line: `Still missing ${label} — plant the site when you've got mats.`,
    };
  }

  if (snap.roads.length < 6) {
    return {
      kind: "roads",
      line: "Lay a few more road tiles — neighbors follow packed dirt when it's there.",
    };
  }

  const barkeeperIdle =
    !snap.residentWants.barkeeper ||
    snap.residentWants.barkeeper.status === "idle";
  const barkeeperActive =
    snap.residentWants.barkeeper?.status === "active" ||
    snap.residentWants.barkeeper?.status === "building";
  const rustActive =
    snap.residentWants.rust?.status === "active" ||
    snap.residentWants.rust?.status === "building";
  const calActive =
    snap.residentWants.cal?.status === "active" ||
    snap.residentWants.cal?.status === "building";

  if (barkeeperActive) {
    return {
      kind: "want",
      line: "Barkeeper's still waiting on that well near the Saloon.",
    };
  }
  if (rustActive) {
    return {
      kind: "want",
      line: "Rust still wants a fire close to his cabin.",
    };
  }
  if (calActive) {
    return {
      kind: "want",
      line: "Cal still wants a well close to his cabin.",
    };
  }
  if (
    barkeeperIdle &&
    snap.settledSpecialists.includes(BARKEEPER_LURE.id) &&
    snap.residentWants.barkeeper?.status !== "satisfied"
  ) {
    return {
      kind: "want",
      line: "Ask the barkeeper if he needs something — neighbors settle faster when you listen.",
    };
  }

  const missingDwelling = PROSPERITY_DWELLINGS.filter((id) => {
    const p = snap.placements.find((x) => x.buildingId === id);
    return !isComplete(p);
  });
  if (missingDwelling.length > 0) {
    const id = missingDwelling[0]!;
    const label =
      id === "homestead"
        ? "your Homestead"
        : id === "rusts_cabin"
          ? "Rust's cabin"
          : id === "cals_cabin"
            ? "Cal's cabin"
            : id === "veras_cabin"
              ? "Vera's cabin"
              : id;
    return {
      kind: "dwelling",
      line: `Still no ${label} — another roof means another neighbor.`,
    };
  }

  const painted = snap.placements.filter(
    (p) => isComplete(p) && !!p.paintId,
  ).length;
  if (painted < 2) {
    return {
      kind: "paint",
      line: "A splash of paint on a finished landmark makes the yard feel owned.",
    };
  }

  return {
    kind: "none",
    line: "Keep walking the loop — Forest, Cave, talk to me, rebuild.",
  };
}

function prettyBuilding(id: BuildingId): string {
  switch (id) {
    case "saloon":
      return "Saloon";
    case "workshop":
      return "Workshop";
    case "trading_post":
      return "Trading Post";
    case "watchtower":
      return "Watchtower";
    case "well":
      return "Well";
    case "stash":
      return "Stash";
    case "maes_hut":
      return "Mae's hut";
    default:
      return id;
  }
}

/** Soft praise when ≥ Settled — optional third Board line. */
export function prosperityPraiseLine(tier: ProsperityTier): string | null {
  if (tier.min < 40) return null;
  if (tier.id === "settled") {
    return "Proud of this yard — keep listening to folks and the dust stays kind.";
  }
  if (tier.id === "bustling") {
    return "You're building a place people want to stay.";
  }
  return "Dustwell's singing — this is the Culture dust dream.";
}

/**
 * Full Mae Board body for › How's the town?
 * 2–4 short Karla lines — never sleep / forage / overnight summary.
 */
export function formatMaeTownReport(
  snap: ProsperitySnapshot,
  opts?: { stainTeaseLine?: string | null },
): string {
  const breakdown = computeProsperity(snap);
  const tier = prosperityTier(breakdown.score);
  const vibe = prosperityVibeLine(tier);
  const nudge = prosperityNudge(snap);
  const praise = prosperityPraiseLine(tier);
  const stain = opts?.stainTeaseLine?.trim() || null;

  const lines = [
    `Mae: ${tier.name}. ${vibe}`,
    `Mae: ${nudge.line}`,
  ];
  if (stain) {
    lines.push(`Mae: ${stain}`);
  } else if (praise) {
    lines.push(`Mae: ${praise}`);
  }
  return lines.join("\n\n");
}

/** Outdoor toast when a tier threshold is newly crossed upward. */
export function prosperityTierToast(threshold: number): string {
  switch (threshold) {
    case 20:
      return "Town's starting to stir.";
    case 40:
      return "Town's looking settled.";
    case 60:
      return "Town's getting bustling.";
    case 80:
      return "Town's flourishing.";
    default:
      return "Town's looking better.";
  }
}

/**
 * Which toast thresholds are newly crossed going from `prev` → `next`.
 * Only upward crosses; each threshold once (caller persists toastedTiers).
 */
export function newProsperityToastThresholds(
  prevScore: number,
  nextScore: number,
  alreadyToasted: readonly number[],
): number[] {
  const out: number[] = [];
  for (const t of PROSPERITY_TOAST_THRESHOLDS) {
    if (alreadyToasted.includes(t)) continue;
    if (prevScore < t && nextScore >= t) out.push(t);
  }
  return out;
}

/** buildAdvisor soft append when score is still Dust (&lt; Stirring). */
export function prosperityAdvisorNudge(score: number): string | null {
  if (score >= 20) return null;
  return "Yard's still Dust — a road, a roof, or listening to a neighbor would stir it.";
}
