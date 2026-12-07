/**
 * D6 — Wanted scrap board (soft Cave jobs).
 *
 * Fantasy: the town pins canyon work so Cave is not optional vs Forest.
 * Soft = one active job, deliver canyon mats or reach a depth, turn in at the
 * board for a town-side payout. Not a full quest system (that is later B2).
 */

import type { Inventory, MaterialId } from "./materials";
import { MATERIALS } from "./materials";

export type WantedJobId =
  | "ore_haul"
  | "scrap_haul"
  | "relic_tip"
  | "dustjaw_reach";

export type WantedJobKind = "deliver" | "depth";

export interface WantedJobDef {
  id: WantedJobId;
  /** Short poster title on the Board. */
  title: string;
  /** One-line why (Cave push). */
  blurb: string;
  kind: WantedJobKind;
  /** Deliver jobs: mats the board takes from the pack. */
  deliver?: Partial<Inventory>;
  /** Depth jobs: deepestFloor must reach this after accept. */
  minDeepest?: number;
  /** Town pays you for the canyon haul. */
  reward: Partial<Inventory>;
  /**
   * Soft unlock — job appears after this many successful turn-ins
   * (0 = available from the start).
   */
  unlockAfterTurnIns: number;
}

/**
 * A5 payoffs — canyon risk should buy a better town rebuild than Forest farming
 * the same wood/hide/herbs. Depth jobs return canyon mats for stash taxes.
 */
export const WANTED_JOBS: Record<WantedJobId, WantedJobDef> = {
  ore_haul: {
    id: "ore_haul",
    title: "Ore haul",
    blurb: "Bring ore from the Cave so Mae can make nails.",
    kind: "deliver",
    deliver: { ore: 2 },
    reward: { wood: 6, hide: 2, herbs: 1 },
    unlockAfterTurnIns: 0,
  },
  scrap_haul: {
    id: "scrap_haul",
    title: "Scrap metal dive",
    blurb: "There isn't much scrap metal in the Forest. Bring scrap metal from the Cave.",
    kind: "deliver",
    deliver: { scrap: 3 },
    reward: { wood: 5, herbs: 2, hide: 1 },
    unlockAfterTurnIns: 0,
  },
  relic_tip: {
    id: "relic_tip",
    title: "Relic hunt",
    blurb: "Bring one relic from the Cave for the town records.",
    kind: "deliver",
    deliver: { relics: 1 },
    reward: { wood: 6, hide: 2, herbs: 2, scrap: 1 },
    unlockAfterTurnIns: 1,
  },
  dustjaw_reach: {
    id: "dustjaw_reach",
    title: "Dustjaw hunt",
    blurb: "Reach Cave Floor 3, where Dustjaw lives. Come back alive.",
    kind: "depth",
    minDeepest: 3,
    reward: { ore: 3, relics: 1, scrap: 3 },
    unlockAfterTurnIns: 2,
  },
};

export const WANTED_JOB_IDS = Object.keys(WANTED_JOBS) as WantedJobId[];

export function wantedJobById(id: string | null | undefined): WantedJobDef | null {
  if (!id) return null;
  return id in WANTED_JOBS ? WANTED_JOBS[id as WantedJobId] : null;
}

/** Jobs the board may pin right now (soft rotation by turn-in count). */
export function offeredWantedJobs(turnIns: number): WantedJobDef[] {
  return WANTED_JOB_IDS.map((id) => WANTED_JOBS[id]).filter(
    (j) => turnIns >= j.unlockAfterTurnIns,
  );
}

/** Player-facing cost line: "2 Ore". */
export function formatWantedDeliver(cost: Partial<Inventory>): string {
  return (Object.keys(cost) as MaterialId[])
    .filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${cost[k]} ${MATERIALS[k].name}`)
    .join(", ");
}

/** Player-facing reward line: "+4 Wood, +1 Hide". */
export function formatWantedReward(loot: Partial<Inventory>): string {
  return (Object.keys(loot) as MaterialId[])
    .filter((k) => (loot[k] ?? 0) > 0)
    .map((k) => `+${loot[k]} ${MATERIALS[k].name}`)
    .join(", ");
}
