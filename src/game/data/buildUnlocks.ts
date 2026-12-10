/**
 * Build menu progression: a new save starts with the Campfire only.
 * Each other building appears once its milestone is reached (Chapter 1 order).
 * Roads and scenery are not gated here. Blueprint-scrap rows (Watchtower) keep
 * their own lock, and the Water Tower is reward-only.
 */

import type { BuildingId } from "./buildings";

export type UnlockNeed =
  /** Campfire placed. */
  | { type: "campfire" }
  /** A building is placed (site or finished). */
  | { type: "placed"; id: BuildingId }
  /** A building is finished. */
  | { type: "finished"; id: BuildingId }
  /** Reached at least this Cave floor. */
  | { type: "floor"; floor: number }
  /** Town Rank step (0 Dust, 1 Stirring, 2 Settled, 3 Bustling, 4 Flourishing). */
  | { type: "rank"; step: number }
  /** A camp resident (data/campResidents.ts) has come to town. */
  | { type: "resident"; id: string };

export interface BuildUnlock {
  need: UnlockNeed;
  /** Short plain-English line shown if someone asks why it's missing. */
  hint: string;
}

/** Buildings not listed here are open as soon as the campfire is down. */
export const BUILD_UNLOCKS: Partial<Record<BuildingId, BuildUnlock>> = {
  stash: { need: { type: "campfire" }, hint: "Build the campfire first." },
  caravan_pad: { need: { type: "campfire" }, hint: "Build the campfire first." },
  saloon: {
    need: { type: "placed", id: "caravan_pad" },
    hint: "Build the Wagon Pad so travelers can arrive.",
  },
  well: {
    need: { type: "floor", floor: 1 },
    hint: "Clear the first Cave floor to find ore.",
  },
  workshop: {
    need: { type: "finished", id: "saloon" },
    hint: "Finish the Saloon first.",
  },
  homestead: {
    need: { type: "finished", id: "saloon" },
    hint: "Finish the Saloon first.",
  },
  rusts_cabin: {
    need: { type: "placed", id: "well" },
    hint: "Build the Well first.",
  },
  cals_cabin: {
    need: { type: "placed", id: "rusts_cabin" },
    hint: "Build Rust's Cabin first.",
  },
  trading_post: {
    need: { type: "finished", id: "workshop" },
    hint: "Finish the Workshop first.",
  },
  maes_hut: { need: { type: "rank", step: 1 }, hint: "The town needs to grow first." },
  schoolhouse: {
    need: { type: "resident", id: "teacher" },
    hint: "Wait for the schoolteacher to arrive.",
  },
  livery_stable: {
    need: { type: "rank", step: 1 },
    hint: "The town needs to grow first.",
  },
};
