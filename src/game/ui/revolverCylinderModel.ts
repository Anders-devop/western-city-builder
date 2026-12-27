/**
 * Pure state for the revolver cylinder on the fire button. No Phaser here,
 * so the rules (which chamber is at the loading gate, spin on shot, fill on
 * reload) can be tested on their own. The view is in RevolverCylinder.ts.
 *
 * Chambers are indexed 0..n-1 in the cylinder's own frame. `rotTarget` counts
 * whole steps turned so far; chamber k sits at the gate when (k + rot) % n is 0.
 */

export interface CylinderModel {
  n: number;
  loaded: boolean[];
  /** Whole steps turned (logical; the view eases toward it). */
  rotTarget: number;
  /** When each chamber last loaded, in ms; drives the slide-in. */
  arrivedAt: number[];
}

export function createCylinder(n: number, ammo: number): CylinderModel {
  const size = Math.max(1, Math.floor(n));
  const loaded = Array.from({ length: size }, (_, i) => i < ammo);
  return {
    n: size,
    loaded,
    rotTarget: 0,
    arrivedAt: loaded.map(() => -Infinity),
  };
}

/** Chamber index at the loading gate (top of the cylinder). */
export function gateChamber(m: CylinderModel): number {
  return (((m.n - (m.rotTarget % m.n)) % m.n) + m.n) % m.n;
}

export function loadedCount(m: CylinderModel): number {
  return m.loaded.reduce((c, v) => (v ? c + 1 : c), 0);
}

/** Fire: empty the next loaded chamber at the gate, then spin one step. */
export function fireChamber(m: CylinderModel): boolean {
  for (let i = 0; i < m.n; i++) {
    const g = gateChamber(m);
    m.rotTarget += 1;
    if (m.loaded[g]) {
      m.loaded[g] = false;
      return true;
    }
  }
  return false;
}

/** Reload: load the next empty chamber at the gate, then spin one step. */
export function loadChamber(m: CylinderModel, now: number): boolean {
  for (let i = 0; i < m.n; i++) {
    const g = gateChamber(m);
    m.rotTarget += 1;
    if (!m.loaded[g]) {
      m.loaded[g] = true;
      m.arrivedAt[g] = now;
      return true;
    }
  }
  return false;
}

/**
 * Bring the cylinder in line with the scene's numbers. `reloadFrac` is 0..1
 * while reloading (bullets slide in as it runs) or -1 when not reloading
 * (then the cylinder shows `ammo` loaded chambers).
 */
export function syncCylinder(
  m: CylinderModel,
  ammo: number,
  cylinder: number,
  reloadFrac: number,
  now: number,
): CylinderModel {
  if (m.n !== Math.max(1, Math.floor(cylinder))) {
    return syncCylinder(createCylinder(cylinder, ammo), ammo, cylinder, reloadFrac, now);
  }
  const reloading = reloadFrac >= 0;
  const target = reloading
    ? Math.min(m.n, Math.floor(Math.min(1, reloadFrac) * m.n))
    : Math.min(m.n, Math.max(0, ammo));
  let count = loadedCount(m);
  while (count > target) {
    if (!fireChamber(m)) break;
    count -= 1;
  }
  while (count < target) {
    if (!loadChamber(m, now)) break;
    count += 1;
  }
  return m;
}
