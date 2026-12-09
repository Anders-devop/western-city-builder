/**
 * D8b — Revolver. The player starts with it; the Smith tunes it up.
 * Melee stays the stronger primary hit (10 + Workshop bonus); the gun is
 * for kiting and boss fights. Ammo is free, the cylinder just needs a reload.
 */

export interface RevolverTier {
  tier: 1 | 2 | 3 | 4;
  name: string;
  damage: number;
  cylinder: number;
}

export const REVOLVER_TIERS: RevolverTier[] = [
  { tier: 1, name: "Old Revolver", damage: 6, cylinder: 6 },
  { tier: 2, name: "Rifled Barrel", damage: 8, cylinder: 6 },
  { tier: 3, name: "Long Cylinder", damage: 10, cylinder: 8 },
  { tier: 4, name: "Marshal's Colt", damage: 12, cylinder: 8 },
];

export const REVOLVER_MAX_TIER = 4;
/** Milliseconds between shots. */
export const REVOLVER_FIRE_COOLDOWN_MS = 340;
/** Milliseconds to reload an empty cylinder. */
export const REVOLVER_RELOAD_MS = 1100;
/** Auto-aim reach in pixels: most of a phone screen, not just melee-plus. */
export const REVOLVER_RANGE = 400;

export function clampRevolverTier(n: unknown): 1 | 2 | 3 | 4 {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.floor(n) : 1;
  return Math.min(REVOLVER_MAX_TIER, Math.max(1, v)) as 1 | 2 | 3 | 4;
}

export function revolverStats(tier: number): RevolverTier {
  return REVOLVER_TIERS[clampRevolverTier(tier) - 1];
}

/**
 * Pick the enemy to shoot: nearest in range, with a bonus for the way the
 * player is facing. Returns the index in `targets`, or -1 when none in range.
 */
export function pickRevolverTarget(
  px: number,
  py: number,
  facingX: number,
  facingY: number,
  targets: { x: number; y: number }[],
  range = REVOLVER_RANGE,
  canSee?: (t: { x: number; y: number }) => boolean,
): number {
  let best = -1;
  let bestScore = Infinity;
  const fl = Math.hypot(facingX, facingY) || 1;
  const fx = facingX / fl;
  const fy = facingY / fl;
  targets.forEach((t, i) => {
    const dx = t.x - px;
    const dy = t.y - py;
    const d = Math.hypot(dx, dy);
    if (d > range || d === 0) return;
    if (canSee && !canSee(t)) return;
    const dot = (dx / d) * fx + (dy / d) * fy;
    const score = d - dot * 60;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/**
 * True when no wall tile (anything other than floor, value 1) lies on the
 * straight line between two pixel points. Steps in quarter-tile increments.
 */
export function hasLineOfSight(
  tiles: number[][],
  tile: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): boolean {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / (tile / 4)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const tx = Math.floor((x0 + (x1 - x0) * t) / tile);
    const ty = Math.floor((y0 + (y1 - y0) * t) / tile);
    if (tiles[ty]?.[tx] !== 1) return false;
  }
  return true;
}
