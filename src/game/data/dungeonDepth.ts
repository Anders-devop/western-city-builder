/**
 * A3 dungeon depth goals — floors 3 / 5 / 7 / 9 / 11 are milestones with boss-lite fights
 * and first-clear relic caches so going deeper feels purposeful.
 *
 * A3b continue-or-leave: after clearing a floor you can push deeper without
 * returning to the town campfire. Each continue in a dive adds
 * CONTINUE_LOOT_BONUS_PER_FLOOR to loot (additive stacking — streak 1 = +20%,
 * streak 2 = +40%, …).
 *
 * Tunable here (not buried in the scene) so a balance pass can tweak without
 * hunting through combat code.
 */

import type { Inventory, MaterialId } from "./materials";

/**
 * Additive loot bonus per continue in the current dive.
 * Example: 0.2 → first continue = +20% loot on the next floor, second = +40%.
 */
export const CONTINUE_LOOT_BONUS_PER_FLOOR = 0.2;

/** A3c: how far (in tiles) the main camera reveals around the player. */
export const DUNGEON_VISION_TILES = 3.25;

export const MILESTONE_FLOORS = [3, 5, 7, 9, 10, 11, 12] as const;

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
      hp: 48,
      dmg: 11,
      speed: 60,
      // Keep ≤ TILE (36) so bosses can leave the exit-room doorway
      size: 34,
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
      hp: 70,
      dmg: 13,
      speed: 64,
      size: 36,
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
      // Tuned so a stock digger can finish without building upgrades
      hp: 90,
      dmg: 14,
      speed: 66,
      size: 36,
    },
  },
  9: {
    floor: 9,
    title: "Floor 9 · Rimrock Widow",
    firstClearLoot: { relics: 6, ore: 5, scrap: 4, hide: 3 },
    repeatClearLoot: { relics: 2, ore: 2, scrap: 1 },
    boss: {
      texture: "enemy-boss",
      name: "Rimrock Widow",
      hp: 100,
      dmg: 15,
      speed: 68,
      size: 36,
    },
  },
  // The mine's second floor, right after the canyon (story beat 4).
  10: {
    floor: 10,
    title: "Floor 10 · Hans Henrik",
    firstClearLoot: { relics: 7, ore: 5, scrap: 4, hide: 3 },
    repeatClearLoot: { relics: 2, ore: 2, scrap: 1 },
    boss: {
      texture: "enemy-boss",
      name: "Hans Henrik",
      hp: 110,
      dmg: 15,
      speed: 68,
      size: 36,
    },
  },
  11: {
    floor: 11,
    title: "Floor 11 · Deadwood Marshal",
    firstClearLoot: { relics: 8, ore: 6, scrap: 5, hide: 4 },
    repeatClearLoot: { relics: 3, ore: 2, scrap: 2 },
    boss: {
      texture: "enemy-boss",
      name: "Deadwood Marshal",
      hp: 120,
      dmg: 16,
      speed: 70,
      size: 36,
    },
  },
  // Final dive (story beat 8): Lars Larsen waits at the bottom of the mine.
  12: {
    floor: 12,
    title: "Floor 12 · Lars Larsen",
    firstClearLoot: { relics: 10, ore: 6, scrap: 6, hide: 4 },
    repeatClearLoot: { relics: 3, ore: 2, scrap: 2 },
    boss: {
      texture: "enemy-lars",
      name: "Lars Larsen",
      hp: 180,
      dmg: 18,
      speed: 75,
      size: 38,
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
    return `All blueprints found · exploring Floor ${currentFloor}`;
  }
  return `Next goal: ${next.title}`;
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

/** 1 + streak * CONTINUE_LOOT_BONUS_PER_FLOOR */
export function continueLootMultiplier(streak: number): number {
  return 1 + Math.max(0, streak) * CONTINUE_LOOT_BONUS_PER_FLOOR;
}

/** Whole-number percent for UI (“+20% loot”). */
export function continueLootBonusPercent(streak: number): number {
  return Math.round(Math.max(0, streak) * CONTINUE_LOOT_BONUS_PER_FLOOR * 100);
}

/**
 * Scale a loot table by the dive continue streak.
 * Never shrinks a positive pile (round, then clamp to at least the base amount).
 */
export function scaleLootByContinue(
  loot: Partial<Inventory>,
  streak: number,
): Partial<Inventory> {
  const mult = continueLootMultiplier(streak);
  if (mult <= 1) return { ...loot };
  const out: Partial<Inventory> = {};
  for (const k of Object.keys(loot) as MaterialId[]) {
    const n = loot[k] ?? 0;
    if (n > 0) out[k] = Math.max(n, Math.round(n * mult));
  }
  return out;
}
