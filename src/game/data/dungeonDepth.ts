/**
 * A3 dungeon depth goals — floors 3 / 5 / 7 are milestones with boss-lite fights
 * and first-clear relic caches so going deeper feels purposeful.
 *
 * Tunable here (not buried in the scene) so a balance pass can tweak without
 * hunting through combat code.
 */

import type { Inventory, MaterialId } from "./materials";

export const MILESTONE_FLOORS = [3, 5, 7] as const;

export type MilestoneFloor = (typeof MILESTONE_FLOORS)[number];

export interface BossLiteDef {
  /** Texture key generated in BootScene */
  texture: string;
  /** Short name flashed when the boss appears / dies */
  name: string;
  /** Base HP before floor scaling */
  hp: number;
  /** Contact damage */
  dmg: number;
  /** Chase speed (px/s) — a bit faster than regulars */
  speed: number;
  /** Display size (bigger silhouette so it reads as a boss) */
  size: number;
}

export interface MilestoneDef {
  floor: MilestoneFloor;
  /** Shown in town / cave HUD as the next goal */
  title: string;
  /** First-time clear cache (bigger than a normal floor clear) */
  firstClearLoot: Partial<Record<MaterialId, number>>;
  /** Extra loot if you revisit a milestone floor you already claimed */
  repeatClearLoot: Partial<Record<MaterialId, number>>;
  boss: BossLiteDef;
}

export const MILESTONES: Record<MilestoneFloor, MilestoneDef> = {
  3: {
    floor: 3,
    title: "Floor 3 · Dustjaw",
    firstClearLoot: { relics: 2, ore: 2, scrap: 2 },
    repeatClearLoot: { relics: 1, scrap: 1 },
    boss: {
      texture: "enemy-boss",
      name: "Dustjaw",
      hp: 55,
      dmg: 12,
      speed: 62,
      size: 38,
    },
  },
  5: {
    floor: 5,
    title: "Floor 5 · Red Mesa Chief",
    firstClearLoot: { relics: 3, ore: 3, hide: 2, scrap: 2 },
    repeatClearLoot: { relics: 1, ore: 1 },
    boss: {
      texture: "enemy-boss",
      name: "Red Mesa Chief",
      hp: 80,
      dmg: 15,
      speed: 68,
      size: 42,
    },
  },
  7: {
    floor: 7,
    title: "Floor 7 · Hollow Gulch Warden",
    firstClearLoot: { relics: 5, ore: 4, scrap: 3, hide: 2 },
    repeatClearLoot: { relics: 2, ore: 1, scrap: 1 },
    boss: {
      texture: "enemy-boss",
      name: "Hollow Gulch Warden",
      hp: 110,
      dmg: 18,
      speed: 74,
      size: 46,
    },
  },
};

export function isMilestoneFloor(floor: number): floor is MilestoneFloor {
  return (MILESTONE_FLOORS as readonly number[]).includes(floor);
}

export function getMilestone(floor: number): MilestoneDef | null {
  return isMilestoneFloor(floor) ? MILESTONES[floor] : null;
}

/** Soonest milestone floor the player has not claimed yet. */
export function nextMilestoneGoal(claimed: number[]): MilestoneDef | null {
  for (const floor of MILESTONE_FLOORS) {
    if (!claimed.includes(floor)) return MILESTONES[floor];
  }
  return null;
}

/** Plain English for HUD / town toast */
export function depthGoalHint(
  _deepestFloor: number,
  claimed: number[],
  currentFloor: number,
): string {
  const next = nextMilestoneGoal(claimed);
  if (!next) {
    return `Canyon mastered · diving floor ${currentFloor}`;
  }
  return `Depth goal: ${next.title}`;
}

export function formatLootParts(
  loot: Partial<Inventory>,
  names: Record<MaterialId, { name: string }>,
): string {
  return (Object.keys(loot) as MaterialId[])
    .filter((k) => (loot[k] ?? 0) > 0)
    .map((k) => `+${loot[k]} ${names[k].name}`)
    .join(" ");
}
