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
import { wantById } from "../data/wants";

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
  for (const e of Object.values(snap.residentWants.extra ?? {})) {
    if (e.status === "satisfied") wants += PROSPERITY.satisfiedWant;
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
      return "Dustwell is still mostly empty dirt. It needs buildings and roads.";
    case "stirring":
      return "Dustwell is starting to come alive, with neighbors and paths appearing.";
    case "settled":
      return "Dustwell feels settled. People have places to go and roads to walk.";
    case "bustling":
      return "Dustwell is busy and starting to feel like a real town.";
    case "flourishing":
      return "Dustwell is thriving. It looks lived-in and well cared for.";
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
      line: `The town still needs ${label}. Place a site for it when you have the materials.`,
    };
  }

  if (snap.roads.length < 6) {
    return {
      kind: "roads",
      line: "Lay a few more road tiles. Neighbors like having roads to walk on.",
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
      line: "The barkeeper still wants a well near the Saloon.",
    };
  }
  if (rustActive) {
    return {
      kind: "want",
      line: "Rust still wants a campfire near his cabin.",
    };
  }
  if (calActive) {
    return {
      kind: "want",
      line: "Cal still wants a well near his cabin.",
    };
  }
  const activeExtra = Object.entries(snap.residentWants.extra ?? {}).find(
    ([, e]) => e.status === "active",
  );
  if (activeExtra) {
    const line = wantById(activeExtra[0])?.waiting.replace(/^\w+: /, "");
    if (line) return { kind: "want", line };
  }
  if (
    barkeeperIdle &&
    snap.settledSpecialists.includes(BARKEEPER_LURE.id) &&
    snap.residentWants.barkeeper?.status !== "satisfied"
  ) {
    return {
      kind: "want",
      line: "Ask the barkeeper if he needs anything. Neighbors settle in faster when you help them.",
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
          : "Cal's cabin";
    return {
      kind: "dwelling",
      line: `The town still has no ${label}. Every new home brings a new neighbor.`,
    };
  }

  const painted = snap.placements.filter(
    (p) => isComplete(p) && !!p.paintId,
  ).length;
  if (painted < 2) {
    return {
      kind: "paint",
      line: "Painting a finished building makes the town feel more like home.",
    };
  }

  return {
    kind: "none",
    line: "Keep going: gather in the Forest and Cave, talk to me, and rebuild.",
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
    return "I'm proud of this town. Keep helping the neighbors and it will keep growing.";
  }
  if (tier.id === "bustling") {
    return "You're building a place people want to live.";
  }
  return "Dustwell is thriving. This is what we hoped for.";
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
    `${tier.name}. ${vibe}`,
    `${nudge.line}`,
  ];
  if (stain) {
    lines.push(`${stain}`);
  } else if (praise) {
    lines.push(`${praise}`);
  }
  return lines.join("\n\n");
}

/**
 * Phase 0: townsfolk hint at the town's standing in their own words.
 * No digits and no tier names, so the Town Rank stays hidden.
 */
export type TownHintResident = "cal" | "rust" | "barkeeper" | "smith" | "trader";

const RESIDENT_TOWN_HINTS: Record<
  TownHintResident,
  Record<ProsperityTierId, string>
> = {
  cal: {
    dust: "Honest answer? Still mostly dirt out there. A few walls and a path would go a long way.",
    stirring: "It's coming along. I can see neighbors starting to wander over to the porch.",
    settled: "Feels like a proper place now. Folks have somewhere to go in the evening.",
    bustling: "Busy as a fair day. Half the town is out on the road and nobody's complaining.",
    flourishing: "Best it's ever looked. You should be proud of this one, partner.",
  },
  rust: {
    dust: "Still a campsite with ambitions. Build a few things and folks will start to stay.",
    stirring: "Something's stirring. More faces at the well than there were a while back.",
    settled: "It's a town now. People have their roads and their corners, and they keep them tidy.",
    bustling: "Lively out there. You can hear the hammering from my porch most hours.",
    flourishing: "Dustwell's humming. I wouldn't have bet on this when you first came in.",
  },
  barkeeper: {
    dust: "Slow night so far. Bring me a few more travelers and I'll have stock to sell.",
    stirring: "Little more business than last week. Folks are stopping for a drink now.",
    settled: "Good crowd tonight. The saloon feels like it belongs to the town.",
    bustling: "Busy as a payday. I'm pouring as fast as I can and loving it.",
    flourishing: "Best run this saloon has ever had. Dustwell's doing right by us.",
  },
  smith: {
    dust: "Not much call for iron yet. Build a few things and the anvil will ring more.",
    stirring: "Ore's coming in now and folks want their tools fixed. Good sign.",
    settled: "Steady work at the forge. The town's got its own shape and it needs tools.",
    bustling: "Hammer's hot from dawn. Half of Dustwell wants something mended.",
    flourishing: "Dustwell's forge has never run this hot. Proud to be part of it.",
  },
  trader: {
    dust: "Thin pickings out here. Get a few more buildings up and the wagons will come.",
    stirring: "Caravans are stopping by now and then. Keep the road busy.",
    settled: "Good trade this week. Folks have goods to move and coin to spend.",
    bustling: "Wagons in and out all day. This town draws traders from far off.",
    flourishing: "Best market on the trail, and I've seen a few. Dustwell's on the map now.",
  },
};

export function residentTownHint(
  resident: TownHintResident,
  score: number,
): string {
  return RESIDENT_TOWN_HINTS[resident][prosperityTier(score).id];
}

/** Outdoor toast when a tier threshold is newly crossed upward. */
export function prosperityTierToast(threshold: number): string {
  switch (threshold) {
    case 20:
      return "The town is starting to come alive.";
    case 40:
      return "The town is looking settled.";
    case 60:
      return "The town is getting busy.";
    case 80:
      return "The town is thriving.";
    default:
      return "The town is looking better.";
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
  return "The town is still just dust. A road, a building, or helping a neighbor would get it going.";
}
