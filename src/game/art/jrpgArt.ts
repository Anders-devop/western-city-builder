/**
 * Dustwell JRPG art kit (see docs/design/art-style.md).
 *
 * Everything is drawn on a chunky "art pixel" grid (1 art pixel = U screen
 * pixels) with a limited warm palette, a dark brown outline and a light source
 * from the top-left. Textures are baked once with Phaser graphics so there are
 * no image files to ship.
 */

import Phaser from "phaser";
import type { BuildingId } from "../data/buildings";

/** Screen pixels per art pixel. Town tile (52px) = 26 art pixels. */
export const U = 2;

export const PAL = {
  outline: 0x2b1a12,
  dust: 0xdcbb7c,
  dustHi: 0xe9cf98,
  dustLo: 0xc7a263,
  dirt: 0xb48a52,
  dirtLo: 0x946c3c,
  grass: 0x8f9a52,
  grassLo: 0x6f7a3a,
  wood: 0x9a6a3a,
  woodHi: 0xbd8a50,
  woodLo: 0x6e4727,
  stone: 0x9b948a,
  stoneHi: 0xbab3a6,
  stoneLo: 0x6b655c,
  water: 0x3a7ca8,
  waterHi: 0x8fc4e0,
  gold: 0xf2d27a,
  red: 0xb8483a,
  cream: 0xeadcb8,
} as const;

export type G = Phaser.GameObjects.Graphics;

export function shade(color: number, f: number): number {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return (ch((color >> 16) & 0xff) << 16) | (ch((color >> 8) & 0xff) << 8) | ch(color & 0xff);
}

/** Fill a rect given in art-pixel units. */
export function r(g: G, x: number, y: number, w: number, h: number, color: number, a = 1): void {
  g.fillStyle(color, a);
  g.fillRect(x * U, y * U, w * U, h * U);
}

function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function bake(
  scene: Phaser.Scene,
  key: string,
  wPx: number,
  hPx: number,
  draw: (g: G) => void,
): string {
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({ x: 0, y: 0 });
  draw(g);
  g.generateTexture(key, wPx, hPx);
  g.destroy();
  return key;
}

/** 1-art-pixel outlined box: outline colour, then fill inset by one. */
export function box(g: G, x: number, y: number, w: number, h: number, fill: number): void {
  r(g, x, y, w, h, PAL.outline);
  r(g, x + 1, y + 1, w - 2, h - 2, fill);
}

// ───────────────────────── Ground, roads, fence ─────────────────────────

/** Town ground: sandy tiles with speckles, three variants for a natural look. */
export function makeGroundTextures(scene: Phaser.Scene, tile: number): string[] {
  const n = Math.round(tile / U);
  const specs = [
    { base: PAL.dust, hi: PAL.dustHi, lo: PAL.dustLo, seed: 11 },
    { base: PAL.dust, hi: PAL.dustHi, lo: PAL.dustLo, seed: 23 },
    { base: PAL.dust, hi: PAL.dustHi, lo: PAL.dirt, seed: 37 },
  ];
  return specs.map((s, i) =>
    bake(scene, `jrpg-ground-${i}`, tile, tile, (g) => {
      const rand = rng(s.seed);
      r(g, 0, 0, n, n, s.base);
      for (let k = 0; k < 9; k++) {
        r(g, Math.floor(rand() * (n - 1)), Math.floor(rand() * (n - 1)), 1, 1, s.hi);
      }
      for (let k = 0; k < 7; k++) {
        r(g, Math.floor(rand() * (n - 2)), Math.floor(rand() * (n - 1)), 2, 1, s.lo);
      }
      if (i === 2) {
        // pebble
        const px = 4 + Math.floor(rand() * (n - 10));
        const py = 4 + Math.floor(rand() * (n - 10));
        r(g, px, py, 3, 2, PAL.stoneLo);
        r(g, px, py, 2, 1, PAL.stoneHi);
      }
      if (i === 1) {
        // dry grass tuft
        const px = 3 + Math.floor(rand() * (n - 8));
        const py = 5 + Math.floor(rand() * (n - 10));
        r(g, px, py, 1, 3, PAL.grassLo);
        r(g, px + 2, py + 1, 1, 2, PAL.grass);
        r(g, px + 1, py, 1, 3, PAL.grass);
      }
    }),
  );
}

/** Packed-dirt road. Straight = horizontal; corner = west→north bend (rotated by caller). */
export function makeRoadTextures(scene: Phaser.Scene, tile: number): void {
  const n = Math.round(tile / U);
  const rutBand = (g: G, x: number, y: number, w: number, h: number) => {
    r(g, x, y, w, h, PAL.dirt);
    r(g, x, y, w, 1, shade(PAL.dirt, 1.12));
    r(g, x, y + h - 1, w, 1, PAL.dirtLo);
  };
  bake(scene, "jrpg-road", tile, tile, (g) => {
    r(g, 0, 0, n, n, PAL.dust);
    const rand = rng(5);
    for (let k = 0; k < 6; k++) r(g, Math.floor(rand() * n), Math.floor(rand() * 5), 2, 1, PAL.dustLo);
    for (let k = 0; k < 6; k++) r(g, Math.floor(rand() * n), n - 1 - Math.floor(rand() * 4), 2, 1, PAL.dustLo);
    rutBand(g, 0, 5, n, n - 10);
    // wheel ruts + pebbles
    r(g, 0, 9, n, 1, PAL.dirtLo);
    r(g, 0, n - 10, n, 1, PAL.dirtLo);
    for (let k = 0; k < 5; k++) r(g, Math.floor(rand() * (n - 2)), 11 + Math.floor(rand() * (n - 22)), 1, 1, PAL.dustLo);
  });
  bake(scene, "jrpg-road-corner", tile, tile, (g) => {
    r(g, 0, 0, n, n, PAL.dust);
    const rand = rng(9);
    for (let k = 0; k < 8; k++) r(g, Math.floor(rand() * n), Math.floor(rand() * n), 2, 1, PAL.dustLo);
    // west arm + north arm joined by a rounded bend
    rutBand(g, 0, 5, Math.floor(n / 2) + 5, n - 10 - Math.floor((n - 10) / 2) + 0);
    rutBand(g, Math.floor(n / 2) - 5, 0, 10, Math.floor(n / 2) + 5);
    r(g, 0, 9, Math.floor(n / 2) - 4, 1, PAL.dirtLo);
    r(g, Math.floor(n / 2) - 5, 0, 1, 9, PAL.dirtLo);
  });
}

/** Wooden border fence on sand. */
export function makeFenceTexture(scene: Phaser.Scene, tile: number): string {
  const n = Math.round(tile / U);
  return bake(scene, "jrpg-fence", tile, tile, (g) => {
    r(g, 0, 0, n, n, PAL.dust);
    r(g, 0, 0, n, 1, PAL.dustLo);
    // shadow under rails
    r(g, 0, n - 7, n, 3, shade(PAL.dust, 0.85));
    // rails
    r(g, 0, 8, n, 3, PAL.outline);
    r(g, 0, 9, n, 1, PAL.woodHi);
    r(g, 0, 15, n, 3, PAL.outline);
    r(g, 0, 16, n, 1, PAL.woodHi);
    // posts
    for (const x of [1, Math.floor(n / 2) - 1, n - 4]) {
      r(g, x, 4, 3, 17, PAL.outline);
      r(g, x + 1, 5, 1, 15, PAL.wood);
      r(g, x, 4, 3, 1, PAL.woodHi);
    }
  });
}

// ───────────────────────── Buildings ─────────────────────────

export interface BuildingTextures {
  /** Wall layer (depth 3) and roof layer (depth 4); same size, same centre. */
  wallKey: string;
  roofKey: string;
  widthPx: number;
  heightPx: number;
}

interface Dim {
  gw: number;
  gh: number;
  rh: number;
}

function dims(wPx: number, hPx: number): Dim {
  const gw = Math.ceil(wPx / U);
  const gh = Math.ceil(hPx / U);
  return { gw, gh, rh: Math.max(7, Math.round(gh * 0.44)) };
}

function window3(g: G, x: number, y: number, lit = true): void {
  r(g, x, y, 5, 5, PAL.outline);
  r(g, x + 1, y + 1, 3, 3, lit ? PAL.gold : 0x4a6a7a);
  r(g, x + 2, y + 1, 1, 3, PAL.outline);
  r(g, x + 1, y + 2, 3, 1, PAL.outline);
  r(g, x - 1, y + 5, 7, 1, PAL.woodLo); // sill
}

function barrel(g: G, x: number, y: number): void {
  r(g, x, y, 6, 7, PAL.outline);
  r(g, x + 1, y + 1, 4, 5, PAL.wood);
  r(g, x + 1, y + 2, 4, 1, PAL.woodLo);
  r(g, x + 1, y + 4, 4, 1, PAL.woodLo);
  r(g, x + 1, y + 1, 1, 5, PAL.woodHi);
}

function crate(g: G, x: number, y: number): void {
  box(g, x, y, 6, 6, PAL.woodHi);
  r(g, x + 1, y + 1, 4, 1, PAL.woodLo);
  r(g, x + 2, y + 2, 2, 2, PAL.woodLo);
}

function wallLayer(g: G, id: BuildingId, d: Dim, wall: number): void {
  const { gw, gh, rh } = d;
  const top = rh - 2;
  const hi = shade(wall, 1.14);
  const lo = shade(wall, 0.8);
  // body
  r(g, 0, top, gw, gh - top, PAL.outline);
  r(g, 1, top + 1, gw - 2, gh - top - 2, wall);
  // vertical planks
  for (let x = 4; x < gw - 2; x += 4) r(g, x, top + 2, 1, gh - top - 5, lo);
  r(g, 1, top + 1, 1, gh - top - 2, hi);
  // stone footing
  r(g, 1, gh - 4, gw - 2, 3, PAL.stoneLo);
  for (let x = 1; x < gw - 2; x += 4) r(g, x, gh - 4, 3, 1, PAL.stone);

  const wy = rh + 2;
  const small = gw < 30;
  if (id === "watchtower") {
    // lattice braces
    r(g, 3, top + 3, gw - 6, 1, lo);
    for (let i = 0; i < 3; i++) {
      const y = top + 5 + i * Math.floor((gh - top - 10) / 3);
      r(g, 3, y, gw - 6, 1, lo);
    }
    window3(g, Math.floor(gw / 2) - 2, wy + 2);
    return;
  }
  if (id === "trading_post") {
    // striped awning over the front
    for (let x = 1; x < gw - 1; x++) {
      r(g, x, top + 1, 1, 4, Math.floor(x / 3) % 2 === 0 ? PAL.red : PAL.cream);
    }
    r(g, 1, top + 5, gw - 2, 1, PAL.outline);
    crate(g, 3, gh - 10);
    barrel(g, gw - 9, gh - 11);
    window3(g, Math.floor(gw / 2) - 8, wy + 3);
    return;
  }
  if (small) {
    window3(g, 4, wy + 1);
    if (id === "rusts_cabin" || id === "cals_cabin") crate(g, gw - 8, gh - 10);
    return;
  }
  // wide buildings: two windows flanking the door
  window3(g, 5, wy);
  window3(g, gw - 10, wy);
  if (id === "saloon") {
    // hanging sign
    r(g, 2, wy + 7, 12, 1, PAL.outline);
    box(g, 3, wy + 8, 10, 5, PAL.woodHi);
    r(g, 6, wy + 10, 4, 1, PAL.red);
    barrel(g, gw - 9, gh - 11);
    r(g, 3, gh - 9, 5, 5, PAL.woodLo);
    r(g, 4, gh - 9, 3, 1, PAL.woodHi); // bench
  } else if (id === "homestead") {
    // porch rail and flower box
    r(g, 2, gh - 9, gw - 4, 1, PAL.woodHi);
    for (let x = 3; x < gw - 3; x += 5) r(g, x, gh - 8, 1, 4, PAL.woodLo);
    r(g, 5, wy + 6, 5, 2, PAL.woodLo);
    r(g, 5, wy + 5, 1, 1, PAL.red);
    r(g, 7, wy + 5, 1, 1, PAL.gold);
    r(g, 9, wy + 5, 1, 1, PAL.red);
  } else if (id === "workshop") {
    crate(g, 3, gh - 10);
    // anvil
    r(g, gw - 11, gh - 9, 7, 2, PAL.outline);
    r(g, gw - 10, gh - 9, 5, 1, PAL.stoneHi);
    r(g, gw - 9, gh - 7, 3, 2, PAL.outline);
  } else if (id === "maes_hut") {
    r(g, 5, wy + 6, 5, 2, PAL.woodLo);
    r(g, 6, wy + 5, 1, 1, PAL.gold);
    r(g, 8, wy + 5, 1, 1, PAL.red);
  }
}

/**
 * Western wooden lookout tower (1x2 footprint): splayed timber legs with
 * X-bracing, a plank platform with a rail, a small plank lookout cabin with
 * a window, and a shingled gable roof with a flag. Walls in the wall layer,
 * roof and flag in the roof layer.
 */
function watchtowerLayers(wallG: G, roofG: G, d: Dim, roof: number): void {
  const { gw, gh } = d;
  const cx = Math.floor(gw / 2);
  const ground = gh - 2;
  const py = gh - 20; // platform top
  // ground shadow
  r(wallG, 2, ground, gw - 4, 1, 0x000000, 0.22);
  // splayed outer legs
  for (let y = py + 2; y < ground; y++) {
    const f = (y - py - 2) / Math.max(1, ground - py - 2);
    const lx = Math.round(3 + (1 - 3) * f);
    const rx = Math.round(gw - 4 + ((gw - 2) - (gw - 4)) * f);
    r(wallG, lx, y, 2, 1, PAL.outline);
    r(wallG, lx, y, 1, 1, PAL.wood);
    r(wallG, rx, y, 2, 1, PAL.outline);
    r(wallG, rx, y, 1, 1, PAL.wood);
  }
  // inner legs
  for (const x of [cx - 3, cx + 2]) {
    for (let y = py + 2; y < ground; y++) {
      r(wallG, x, y, 2, 1, PAL.outline);
      r(wallG, x, y, 1, 1, PAL.woodHi);
    }
  }
  // X-bracing between the inner legs and the outer legs
  for (let i = 0; i < ground - py - 6; i++) {
    const y = py + 4 + i;
    const t = i / Math.max(1, ground - py - 6);
    r(wallG, Math.round(4 + t * (cx - 4)), y, 1, 1, PAL.woodLo);
    r(wallG, Math.round(cx - 1 - t * (cx - 4)), y, 1, 1, PAL.woodLo);
    r(wallG, Math.round(gw - 5 - t * (cx - 4)), y, 1, 1, PAL.woodLo);
    r(wallG, Math.round(cx + 2 + t * (cx - 4)), y, 1, 1, PAL.woodLo);
  }
  // platform + rail
  r(wallG, 1, py, gw - 2, 2, PAL.outline);
  r(wallG, 2, py, gw - 4, 1, PAL.woodHi);
  for (let x = 2; x < gw - 2; x += 3) r(wallG, x, py + 1, 1, 1, PAL.woodLo);
  for (const x of [2, gw - 4]) r(wallG, x, py - 3, 2, 3, PAL.outline);
  r(wallG, 2, py - 3, gw - 4, 1, PAL.outline);
  r(wallG, 3, py - 3, gw - 6, 1, PAL.woodHi);
  // lookout cabin: plank walls, a window facing out
  const cy0 = py - 11;
  r(wallG, 5, cy0, 12, 9, PAL.outline);
  r(wallG, 6, cy0 + 1, 10, 7, PAL.wood);
  for (let x = 6; x < 16; x += 3) r(wallG, x, cy0 + 1, 1, 7, PAL.woodLo);
  r(wallG, 6, cy0 + 1, 10, 1, PAL.woodHi);
  r(wallG, 8, cy0 + 3, 4, 3, PAL.outline);
  r(wallG, 9, cy0 + 4, 2, 1, PAL.gold);
  // roof layer: shingled gable with overhang, plus a flag
  const peak = cy0 - 7;
  for (let i = 0; i < 7; i++) {
    const y = peak + i;
    const hw = Math.min(8, 1 + i);
    r(roofG, cx - hw, y, 2 * hw + 1, 1, PAL.outline);
    r(roofG, cx - hw + 1, y, 2 * hw - 1, 1, roof);
    if (i % 2 === 1) r(roofG, cx - hw + 2, y, 2 * hw - 3, 1, shade(roof, 0.75));
  }
  r(roofG, cx - 9, peak + 7, 19, 1, PAL.outline);
  r(roofG, cx - 8, peak + 8, 17, 1, shade(roof, 0.75));
  r(roofG, cx, peak - 4, 1, 5, PAL.outline);
  r(roofG, cx + 1, peak - 4, 4, 2, PAL.red);
}

function roofLayer(g: G, id: BuildingId, d: Dim, roof: number): void {
  const { gw, rh } = d;
  const hi = shade(roof, 1.25);
  const lo = shade(roof, 0.75);
  const tall = id === "watchtower";
  // shingle body with clipped top corners
  r(g, 0, 2, gw, rh - 2, PAL.outline);
  r(g, 1, 1, gw - 2, 1, PAL.outline);
  r(g, 1, 2, gw - 2, rh - 3, roof);
  r(g, 2, 2, gw - 4, 1, hi);
  for (let y = 4, row = 0; y < rh - 2; y += 3, row++) {
    r(g, 1, y, gw - 2, 1, lo);
    const off = row % 2 === 0 ? 0 : 2;
    for (let x = 1 + off; x < gw - 2; x += 4) r(g, x, y + 1, 1, 2, lo);
  }
  r(g, 1, rh - 2, gw - 2, 1, lo);
  // eave shadow on the wall below
  r(g, 1, rh, gw - 2, 1, 0x000000, 0.28);
  r(g, 1, rh + 1, gw - 2, 1, 0x000000, 0.14);

  if (tall) {
    // lantern on top
    r(g, Math.floor(gw / 2) - 1, 0, 3, 3, PAL.outline);
    r(g, Math.floor(gw / 2), 1, 1, 1, PAL.gold);
  }
  if (id === "workshop" || id === "homestead" || id === "maes_hut") {
    const cx = gw - 10;
    r(g, cx, 0, 5, 6, PAL.outline);
    r(g, cx + 1, 1, 3, 5, PAL.stone);
    r(g, cx + 1, 1, 1, 5, PAL.stoneHi);
    if (id === "workshop") {
      r(g, cx + 1, -0, 3, 1, 0x555555);
    }
  }
  if (id === "saloon") {
    // false-front plank trim
    r(g, 2, 3, gw - 4, 1, PAL.woodHi);
  }
}

/** Small building used by the well and stash (own silhouettes). */
function wellLayers(wallG: G, roofG: G, d: Dim): void {
  const { gw, gh } = d;
  const cx = Math.floor(gw / 2);
  // stone ring
  r(wallG, 2, gh - 14, gw - 4, 13, PAL.outline);
  r(wallG, 3, gh - 13, gw - 6, 11, PAL.stone);
  r(wallG, 3, gh - 13, gw - 6, 1, PAL.stoneHi);
  r(wallG, 5, gh - 11, gw - 10, 6, PAL.outline);
  r(wallG, 6, gh - 10, gw - 12, 4, PAL.water);
  r(wallG, 7, gh - 10, 3, 1, PAL.waterHi);
  for (let x = 3; x < gw - 5; x += 4) r(wallG, x, gh - 4, 1, 2, PAL.stoneLo);
  // posts (wall layer) + little roof (roof layer)
  for (const x of [3, gw - 5]) {
    r(wallG, x, gh - 20, 2, 9, PAL.outline);
    r(wallG, x, gh - 19, 1, 8, PAL.wood);
  }
  r(roofG, 0, 1, gw, 7, PAL.outline);
  r(roofG, 1, 2, gw - 2, 5, PAL.woodLo);
  r(roofG, 1, 2, gw - 2, 1, PAL.woodHi);
  r(roofG, 2, 4, gw - 4, 1, shade(PAL.woodLo, 0.8));
  r(roofG, cx, 8, 1, 3, PAL.outline); // rope
  r(roofG, cx - 1, 11, 3, 2, PAL.outline);
}

/** Well with a roofed pump shed over it (Tier 2 "well house"). */
function wellHouseLayers(wallG: G, roofG: G, d: Dim): void {
  const { gw, gh } = d;
  const cx = Math.floor(gw / 2);
  // stone footing
  r(wallG, 2, gh - 7, gw - 4, 6, PAL.outline);
  r(wallG, 3, gh - 6, gw - 6, 4, PAL.stone);
  r(wallG, 3, gh - 6, gw - 6, 1, PAL.stoneHi);
  for (let x = 4; x < gw - 5; x += 4) r(wallG, x, gh - 4, 1, 2, PAL.stoneLo);
  // shed body: plank back wall + side walls, open front onto the well
  r(wallG, 3, gh - 19, gw - 6, 12, PAL.outline);
  r(wallG, 4, gh - 18, gw - 8, 11, shade(PAL.wood, 0.7));
  for (let y = gh - 18; y < gh - 8; y += 3) r(wallG, 4, y, gw - 8, 1, PAL.woodLo);
  // open front: dark recess with a larger water pool showing under the roof
  r(wallG, 7, gh - 14, gw - 14, 7, PAL.outline);
  r(wallG, 8, gh - 13, gw - 16, 5, 0x1c1410);
  r(wallG, 8, gh - 11, gw - 16, 4, PAL.water);
  r(wallG, 8, gh - 11, gw - 16, 1, PAL.waterHi);
  r(wallG, 9, gh - 10, 2, 1, PAL.waterHi);
  // side posts
  for (const x of [3, gw - 5]) {
    r(wallG, x, gh - 19, 2, 12, PAL.outline);
    r(wallG, x, gh - 18, 1, 11, PAL.woodHi);
  }
  // windlass: wooden drum across the opening with a crank handle on one side
  r(wallG, 5, gh - 12, gw - 10, 2, PAL.outline);
  r(wallG, 6, gh - 12, gw - 12, 1, PAL.woodHi);
  r(wallG, gw - 8, gh - 13, 2, 4, PAL.outline);
  r(wallG, gw - 7, gh - 13, 1, 3, PAL.woodLo);
  r(wallG, gw - 9, gh - 14, 3, 2, PAL.outline);
  r(wallG, gw - 8, gh - 14, 1, 1, PAL.gold);
  // thinner pitched shingle roof: low cap, short eave, rope + bucket below
  r(roofG, cx - 5, 0, 10, 2, PAL.outline);
  r(roofG, cx - 4, 1, 8, 1, 0x7d5a3a);
  r(roofG, 0, 2, gw, 7, PAL.outline);
  r(roofG, 1, 3, gw - 2, 5, 0x7d5a3a);
  r(roofG, 1, 3, gw - 2, 1, PAL.woodHi);
  for (let y = 5, row = 0; y < 8; y += 2, row++) {
    r(roofG, 1, y, gw - 2, 1, PAL.woodLo);
    for (let x = 1 + (row % 2) * 2; x < gw - 2; x += 4) r(roofG, x, y + 1, 1, 1, PAL.woodLo);
  }
  r(roofG, 1, 9, gw - 2, 1, 0x000000, 0.28);
  r(roofG, cx, 10, 1, 2, PAL.outline);
  r(roofG, cx - 1, 12, 3, 2, PAL.outline);
  r(roofG, cx, 12, 1, 1, PAL.woodHi);
}

/** Wooden water tower on stilts: braced legs, hooped tank, conical roof. */
function waterTowerLayers(wallG: G, roofG: G, d: Dim): void {
  const { gw, gh } = d;
  const cx = Math.floor(gw / 2);
  r(wallG, 3, gh - 2, gw - 6, 2, 0x000000, 0.22); // shadow
  const legTop = 11;
  const legBot = gh - 2;
  // legs: splayed slightly at the base
  const leg = (x: number, tx: number) => {
    for (let y = legTop; y < legBot; y++) {
      const f = (y - legTop) / (legBot - legTop);
      const lx = Math.round(tx + (x - tx) * f);
      r(wallG, lx, y, 2, 1, PAL.outline);
      r(wallG, lx, y, 1, 1, PAL.wood);
    }
  };
  leg(2, 5);
  leg(gw - 4, gw - 7);
  leg(cx - 1, cx - 1);
  // cross braces
  for (let i = 0; i < gw - 9; i++) {
    const y = legTop + 2 + Math.floor((i * (legBot - legTop - 5)) / (gw - 9));
    r(wallG, 5 + i, y, 1, 1, PAL.woodLo);
    r(wallG, gw - 7 - i, y, 1, 1, PAL.woodLo);
  }
  r(wallG, 3, gh - 8, gw - 6, 1, PAL.woodLo);
  // platform + barrel tank
  r(wallG, 3, legTop - 1, gw - 6, 2, PAL.outline);
  r(wallG, 4, legTop - 1, gw - 8, 1, PAL.woodHi);
  const tx = 4, tw = gw - 8, ty = 3, th = legTop - ty - 1;
  r(wallG, tx - 1, ty, tw + 2, th, PAL.outline);
  r(wallG, tx, ty, tw, th, PAL.wood);
  r(wallG, tx, ty, 2, th, PAL.woodHi);
  r(wallG, tx + tw - 2, ty, 2, th, PAL.woodLo);
  for (let x = tx + 3; x < tx + tw - 2; x += 3) r(wallG, x, ty, 1, th, PAL.woodLo);
  for (const y of [ty + 1, ty + th - 2]) {
    r(wallG, tx - 1, y, tw + 2, 1, PAL.outline);
    r(wallG, tx, y, tw, 1, 0x6a6a6a);
  }
  // spout pipe + drip
  r(wallG, gw - 5, legTop, 2, 4, PAL.outline);
  r(wallG, gw - 4, legTop + 1, 1, 3, 0x6a6a6a);
  r(wallG, gw - 4, legTop + 5, 1, 1, PAL.waterHi);
  // conical roof (roof layer)
  r(roofG, tx - 2, 2, tw + 4, 2, PAL.outline);
  r(roofG, tx - 1, 2, tw + 2, 1, 0x7d5a3a);
  r(roofG, tx, 0, tw, 2, PAL.outline);
  r(roofG, tx + 1, 0, tw - 2, 1, 0x7d5a3a);
  r(roofG, cx - 1, -1 + 1, 2, 1, PAL.outline);
}

/** Big double barn doors with a cross brace. */
function barnDoors(wallG: G, d: Dim, wall: number): void {
  const { gw, gh } = d;
  const cx = Math.floor(gw / 2);
  const lo = shade(wall, 0.6);
  r(wallG, cx - 8, gh - 19, 16, 16, PAL.outline);
  r(wallG, cx - 7, gh - 18, 7, 14, lo);
  r(wallG, cx + 1, gh - 18, 7, 14, lo);
  r(wallG, cx, gh - 18, 1, 14, PAL.outline);
  for (let i = 0; i < 7; i++) {
    r(wallG, cx - 7 + i, gh - 18 + i * 2, 1, 2, PAL.woodHi);
    r(wallG, cx + 7 - i, gh - 18 + i * 2, 1, 2, PAL.woodHi);
  }
}

function stashLayers(wallG: G, d: Dim): void {
  const { gw, gh } = d;
  box(wallG, 2, gh - 15, gw - 4, 14, PAL.wood);
  r(wallG, 3, gh - 14, gw - 6, 1, PAL.woodHi);
  r(wallG, 3, gh - 10, gw - 6, 1, PAL.outline);
  r(wallG, 5, gh - 14, 2, 13, PAL.stoneLo);
  r(wallG, gw - 7, gh - 14, 2, 13, PAL.stoneLo);
  r(wallG, Math.floor(gw / 2) - 1, gh - 11, 3, 3, PAL.gold);
  r(wallG, Math.floor(gw / 2), gh - 10, 1, 1, PAL.outline);
}

/** Livery Stable wall: open front stall, hay and a water trough. */
function stableLayers(wallG: G, roofG: G, d: Dim): void {
  const { gw, gh } = d;
  // Wood frame, open dark stall in the middle
  box(wallG, 1, gh - 15, gw - 2, 14, PAL.wood);
  r(wallG, 2, gh - 14, gw - 4, 1, PAL.woodHi);
  r(wallG, 3, gh - 13, gw - 6, 10, PAL.outline);
  // Hay in the stall
  r(wallG, 4, gh - 6, gw - 8, 3, 0xd8b860);
  r(wallG, 4, gh - 6, gw - 8, 1, 0xf0d890);
  // Posts
  r(wallG, 1, gh - 15, 2, 14, PAL.stoneLo);
  r(wallG, gw - 3, gh - 15, 2, 14, PAL.stoneLo);
  // Trough at the front
  r(wallG, 3, gh - 3, gw - 6, 3, PAL.stoneLo);
  r(wallG, 4, gh - 2, gw - 8, 1, 0x5a8ab0);
  // Roof boards for the thatch-free look
  r(roofG, 0, 0, gw, 1, PAL.outline);
}

/**
 * Tier 2 look for the Saloon, Workshop, Trading Post and Watchtower. Drawn on top of
 * the tier 1 layers: brass eave trim, a red banner, and per-building extras (a second
 * floor with a balcony, a false front, a chimney, a sign board, a cupola). Buildings
 * only one tile tall skip the second floor.
 */
const TIER2_REDRAW = new Set<BuildingId>(["saloon", "workshop", "trading_post", "watchtower"]);

function tier2Upgrade(wg: G, rg: G, d: Dim, id: BuildingId, wall: number, roof: number): void {
  const { gw, gh, rh } = d;
  const cx = Math.floor(gw / 2);
  const wy = rh + 2;
  const floorY = wy + 10;
  const hasFloor = gh >= rh + 26;
  const rail = (): void => {
    r(wg, 2, floorY + 6, gw - 4, 1, PAL.woodHi);
    for (let x = 3; x < gw - 3; x += 4) r(wg, x, floorY + 7, 1, 3, PAL.woodLo);
  };

  // brass eave trim and a red banner hanging from the top corner
  r(rg, 1, rh - 1, gw - 2, 1, PAL.gold);
  const bx = gw - 7;
  r(wg, bx, wy - 1, 5, 8, PAL.outline);
  r(wg, bx + 1, wy, 3, 6, PAL.red);
  r(wg, bx + 1, wy + 3, 3, 1, PAL.gold);

  if (hasFloor) {
    // second floor: a beam, then two windows
    r(wg, 1, floorY - 2, gw - 2, 1, shade(wall, 0.7));
    window3(wg, 5, floorY);
    window3(wg, gw - 10, floorY);
  }

  if (id === "saloon") {
    if (hasFloor) rail();
    // false front parapet with brass trim
    r(rg, cx - 10, 0, 20, 3, shade(roof, 1.15));
    r(rg, cx - 10, 0, 20, 1, PAL.gold);
  } else if (id === "workshop") {
    // stone chimney on the roof
    r(rg, gw - 9, 0, 4, rh - 2, PAL.stone);
    r(rg, gw - 9, 0, 4, 1, PAL.stoneHi);
    r(rg, gw - 10, rh - 3, 6, 1, PAL.outline);
    if (hasFloor) {
      // hoist beam with a pulley over the loft door
      r(wg, cx - 6, floorY - 6, 12, 1, PAL.woodLo);
      r(wg, cx, floorY - 5, 1, 4, PAL.outline);
      r(wg, cx - 1, floorY - 1, 3, 3, PAL.woodHi);
    }
  } else if (id === "trading_post") {
    if (hasFloor) rail();
    // hanging sign board on the roofline
    r(rg, cx - 7, 0, 14, 5, PAL.outline);
    r(rg, cx - 6, 1, 12, 3, PAL.woodHi);
    r(rg, cx - 4, 2, 8, 1, PAL.gold);
  } else if (id === "watchtower") {
    // gold band under the lookout window and a small cupola on top
    r(wg, cx - 3, wy + 8, 6, 1, PAL.gold);
    r(rg, cx - 3, 0, 6, 3, shade(roof, 1.2));
    r(rg, cx - 3, 0, 6, 1, PAL.gold);
  }
}

/**
 * Covered porch along the front of the Saloon, Workshop and Trading Post: a plank
 * deck over the footing, two posts, and a shed awning across the top of the posts.
 * Drawn over the wall, so it reads from the camera on the south face.
 */
const PORCH_IDS = new Set<BuildingId>(["saloon", "workshop", "trading_post"]);

function porchLayer(wg: G, rg: G, d: Dim, roof: number): void {
  const { gw, gh, rh } = d;
  const deckY = gh - 5;
  // deck: boards over the stone footing
  r(wg, 0, deckY, gw, 5, PAL.outline);
  r(wg, 1, deckY + 1, gw - 2, 3, PAL.woodHi);
  for (let x = 3; x < gw - 2; x += 4) r(wg, x, deckY + 1, 1, 3, PAL.woodLo);
  // two posts at the ends of the porch
  for (const px of [1, gw - 4]) {
    r(wg, px, deckY - 11, 3, 11, PAL.outline);
    r(wg, px + 1, deckY - 10, 1, 10, PAL.woodHi);
  }
  // shed awning on top of the posts, with a dark underside
  const ay = deckY - 12;
  r(wg, 0, ay, gw, 2, PAL.outline);
  r(wg, 1, ay, gw - 2, 1, shade(roof, 1.1));
  r(wg, 1, ay + 1, gw - 2, 1, 0x000000, 0.25);
  // awning scallop on the roof layer so it sits on the building's front edge
  r(rg, 0, rh - 1, gw, 1, shade(roof, 0.7));
}

/** Bell tower on the ridge: open arch, bell inside once it is hung. */
function schoolTower(g: G, d: Dim, bell: boolean): void {
  const cx = Math.floor(d.gw / 2);
  // little peaked cap
  r(g, cx - 2, 0, 5, 1, PAL.outline);
  r(g, cx - 3, 1, 7, 1, PAL.outline);
  r(g, cx - 2, 1, 5, 1, PAL.red);
  // tower body, cream with dark arch
  r(g, cx - 5, 2, 11, 10, PAL.outline);
  r(g, cx - 4, 2, 9, 9, PAL.cream);
  r(g, cx - 4, 2, 1, 9, PAL.stoneHi);
  r(g, cx - 2, 3, 5, 7, PAL.outline);
  r(g, cx - 3, 3, 1, 1, PAL.outline);
  if (bell) {
    r(g, cx - 1, 4, 3, 1, PAL.woodLo);
    r(g, cx - 1, 5, 3, 3, PAL.gold);
    r(g, cx - 2, 8, 5, 1, PAL.gold);
    r(g, cx, 9, 1, 1, PAL.woodLo);
  }
}

/** Short picket fence at both front corners: a small yard. */
function schoolFence(g: G, d: Dim): void {
  const y = d.gh - 6;
  for (const x0 of [0, d.gw - 11]) {
    r(g, x0, y + 3, 11, 1, PAL.outline);
    r(g, x0, y + 3, 11, 1, PAL.cream, 0.7);
    for (let i = 0; i < 11; i += 3) {
      r(g, x0 + i, y, 2, 6, PAL.outline);
      r(g, x0 + i, y + 1, 1, 4, PAL.cream);
    }
  }
}

/** Bake wall + roof layers for a placed building at its footprint size. */
export function makeBuildingTextures(
  scene: Phaser.Scene,
  id: BuildingId,
  wPx: number,
  hPx: number,
  wall: number,
  roof: number,
  tier = 1,
): BuildingTextures {
  const d = dims(wPx, hPx);
  const tw = d.gw * U;
  const th = d.gh * U;
  const tag = `${id}-t${tier}-${tw}x${th}-${wall.toString(16)}-${roof.toString(16)}`;
  const wallKey = `jrpg-bld-w-${tag}`;
  const roofKey = `jrpg-bld-r-${tag}`;
  if (!scene.textures.exists(wallKey) || !scene.textures.exists(roofKey)) {
    const wg = scene.make.graphics({ x: 0, y: 0 });
    const rg = scene.make.graphics({ x: 0, y: 0 });
    if (id === "well") {
      if (tier >= 2) wellHouseLayers(wg, rg, d);
      else wellLayers(wg, rg, d);
    } else if (id === "water_tower") {
      waterTowerLayers(wg, rg, d);
    } else if (id === "watchtower") {
      watchtowerLayers(wg, rg, d, roof);
    } else if (id === "stash" && tier >= 2) {
      // Barn: the plank wall and shingle roof, plus big double doors
      wallLayer(wg, id, d, wall);
      roofLayer(rg, id, d, roof);
      barnDoors(wg, d, wall);
    } else if (id === "stash") {
      stashLayers(wg, d);
    } else if (id === "schoolhouse") {
      wallLayer(wg, id, d, wall);
      roofLayer(rg, id, d, roof);
      schoolTower(rg, d, tier >= 2);
      schoolFence(wg, d);
    } else if (id === "livery_stable") {
      stableLayers(wg, rg, d);
      roofLayer(rg, id, d, roof);
    } else {
      wallLayer(wg, id, d, wall);
      roofLayer(rg, id, d, roof);
    }
    if (tier >= 2 && TIER2_REDRAW.has(id)) tier2Upgrade(wg, rg, d, id, wall, roof);
    if (PORCH_IDS.has(id)) porchLayer(wg, rg, d, roof);
    // Always draw a transparent pixel so generateTexture has content to size.
    if (!scene.textures.exists(wallKey)) wg.generateTexture(wallKey, tw, th);
    if (!scene.textures.exists(roofKey)) rg.generateTexture(roofKey, tw, th);
    wg.destroy();
    rg.destroy();
  }
  return { wallKey, roofKey, widthPx: tw, heightPx: th };
}

/** Wooden door slabs for N/S (28×8) and E/W (8×28) faces. */
export function makeDoorTextures(scene: Phaser.Scene): void {
  bake(scene, "jrpg-door-h", 28, 8, (g) => {
    r(g, 0, 0, 14, 4, PAL.outline);
    r(g, 1, 1, 12, 3, PAL.woodLo);
    r(g, 2, 1, 4, 3, PAL.wood);
    r(g, 7, 1, 4, 3, PAL.wood);
    r(g, 6, 1, 1, 3, PAL.outline);
    r(g, 10, 2, 1, 1, PAL.gold);
  });
  bake(scene, "jrpg-door-v", 8, 28, (g) => {
    r(g, 0, 0, 4, 14, PAL.outline);
    r(g, 1, 1, 3, 12, PAL.woodLo);
    r(g, 1, 2, 3, 4, PAL.wood);
    r(g, 1, 7, 3, 4, PAL.wood);
    r(g, 1, 6, 3, 1, PAL.outline);
    r(g, 2, 10, 1, 1, PAL.gold);
  });
}

// ───────────────────────── Scenery ─────────────────────────

export function makeSceneryTextures(scene: Phaser.Scene, px = 50): void {
  const n = Math.round(px / U);
  const cx = Math.floor(n / 2);
  bake(scene, "scenery-tree", px, px, (g) => {
    r(g, cx - 8, n - 5, 17, 3, 0x000000, 0.2);
    // trunk
    r(g, cx - 2, n - 14, 5, 11, PAL.outline);
    r(g, cx - 1, n - 13, 3, 10, PAL.wood);
    r(g, cx - 1, n - 13, 1, 10, PAL.woodHi);
    // canopy: stacked outlined blobs
    const blob = (x: number, y: number, w: number, h: number) => {
      r(g, x - 1, y + 1, w + 2, h - 2, PAL.outline);
      r(g, x, y, w, h, PAL.outline);
      r(g, x + 1, y + 1, w - 2, h - 2, 0x4f7a3a);
    };
    blob(cx - 9, 8, 19, 13);
    blob(cx - 6, 3, 13, 12);
    r(g, cx - 4, 5, 5, 2, 0x73a352);
    r(g, cx - 7, 10, 4, 2, 0x73a352);
    r(g, cx + 2, 14, 6, 2, 0x3a5e2c);
    r(g, cx - 6, 17, 7, 2, 0x3a5e2c);
  });
  bake(scene, "scenery-cactus", px, px, (g) => {
    r(g, cx - 7, n - 5, 15, 3, 0x000000, 0.2);
    box(g, cx - 3, 6, 7, n - 11, 0x5a8f46);
    r(g, cx - 2, 7, 1, n - 13, 0x7bb35a);
    box(g, cx - 10, 11, 6, 4, 0x5a8f46); // left arm
    box(g, cx - 10, 7, 4, 8, 0x5a8f46);
    box(g, cx + 4, 13, 7, 4, 0x5a8f46); // right arm
    box(g, cx + 8, 8, 4, 9, 0x5a8f46);
    r(g, cx - 2, 9, 1, 1, 0xf2e6c0);
    r(g, cx + 2, 15, 1, 1, 0xf2e6c0);
    r(g, cx, 4, 1, 2, PAL.red);
  });
  bake(scene, "scenery-boulder", px, px, (g) => {
    r(g, cx - 11, n - 7, 23, 3, 0x000000, 0.2);
    r(g, cx - 11, 13, 23, 11, PAL.outline);
    r(g, cx - 9, 9, 19, 4, PAL.outline);
    r(g, cx - 10, 14, 21, 9, PAL.stone);
    r(g, cx - 8, 10, 17, 4, PAL.stone);
    r(g, cx - 8, 10, 8, 3, PAL.stoneHi);
    r(g, cx - 10, 14, 5, 3, PAL.stoneHi);
    r(g, cx + 2, 19, 9, 4, PAL.stoneLo);
    r(g, cx - 3, 17, 4, 1, PAL.stoneLo);
  });
  bake(scene, "scenery-pond", px, px, (g) => {
    r(g, 2, 8, n - 4, n - 14, PAL.outline);
    r(g, 4, 6, n - 8, n - 10, PAL.outline);
    r(g, 3, 9, n - 6, n - 16, PAL.dirtLo);
    r(g, 5, 7, n - 10, n - 12, PAL.dirtLo);
    r(g, 5, 10, n - 10, n - 18, PAL.water);
    r(g, 7, 8, n - 14, n - 14, PAL.water);
    r(g, 9, 11, 6, 1, PAL.waterHi);
    r(g, 15, 15, 5, 1, PAL.waterHi);
    r(g, 7, 17, 3, 1, PAL.waterHi);
    // reeds
    r(g, 4, 5, 1, 4, PAL.grassLo);
    r(g, 6, 4, 1, 5, PAL.grass);
  });
  bake(scene, "scenery-flowers", px, px, (g) => {
    const flower = (x: number, y: number, c: number) => {
      r(g, x + 1, y + 2, 1, 4, PAL.grassLo);
      r(g, x, y, 3, 3, PAL.outline);
      r(g, x + 1, y + 1, 1, 1, c);
      r(g, x + 1, y, 1, 1, c);
      r(g, x, y + 1, 1, 1, c);
      r(g, x + 2, y + 1, 1, 1, c);
      r(g, x + 1, y + 2, 1, 1, c);
    };
    r(g, 4, n - 7, 17, 2, 0x000000, 0.15);
    r(g, 5, n - 9, 4, 3, PAL.grass);
    r(g, 12, n - 10, 5, 4, PAL.grass);
    flower(4, 10, 0xe36a8c);
    flower(10, 6, PAL.gold);
    flower(16, 11, 0x9a82e6);
    flower(8, 14, 0xffffff);
  });
  // Reading nook: plank roof over a bench, slate board, shelf of primers.
  bake(scene, "scenery-reading-nook", px, px, (g) => {
    r(g, cx - 9, n - 6, 19, 3, 0x000000, 0.2);
    r(g, cx - 8, n - 9, 2, 6, PAL.outline);
    r(g, cx + 6, n - 9, 2, 6, PAL.outline);
    r(g, cx - 9, n - 10, 19, 2, PAL.outline);
    r(g, cx - 8, n - 9, 17, 1, PAL.wood);
    r(g, cx - 9, 5, 19, 2, PAL.outline);
    r(g, cx - 8, 6, 17, 2, PAL.woodHi);
    r(g, cx - 5, 9, 9, 6, PAL.outline);
    r(g, cx - 4, 10, 7, 4, 0x2a3a2a);
    r(g, cx - 9, n - 14, 3, 1, PAL.outline);
    r(g, cx + 4, n - 14, 1, 4, 0x8a4a2a);
    r(g, cx + 6, n - 14, 1, 4, 0x3a6aa8);
  });
  // Prospector's cache: a battered wooden crate with rusty bands.
  bake(scene, "prop-cache", px, px, (g) => {
    r(g, cx - 10, n - 6, 21, 3, 0x000000, 0.2);
    r(g, cx - 9, 8, 19, n - 14, PAL.outline);
    r(g, cx - 8, 9, 17, n - 16, PAL.wood);
    r(g, cx - 8, 9, 17, 2, PAL.woodHi);
    r(g, cx - 8, 15, 17, 1, PAL.outline);
    r(g, cx - 6, 9, 2, n - 16, 0x8a4a2a);
    r(g, cx + 4, 9, 2, n - 16, 0x8a4a2a);
    r(g, cx - 1, 14, 3, 3, 0xc9a040);
  });
  // Plank bridge: wooden boards across the tile with dark gaps and nail dots.
  bake(scene, "scenery-bridge", px, px, (g) => {
    r(g, 0, 3, n, n - 6, PAL.outline);
    for (let x = 1; x < n - 1; x += 6) {
      r(g, x, 4, 5, n - 8, PAL.wood);
      r(g, x, 4, 5, 1, PAL.woodHi);
      r(g, x + 1, 6, 1, 1, PAL.outline);
      r(g, x + 1, n - 7, 1, 1, PAL.outline);
    }
    r(g, 0, 1, n, 2, PAL.outline);
    r(g, 0, n - 3, n, 2, PAL.outline);
    r(g, 0, 2, n, 1, PAL.woodHi);
  });
  // Supply post: a slatted crate on a post with a rope handle.
  bake(scene, "scenery-supply-post", px, px, (g) => {
    r(g, cx - 9, n - 6, 19, 3, 0x000000, 0.2);
    r(g, cx - 2, n - 12, 5, 9, PAL.outline);
    r(g, cx - 1, n - 12, 3, 9, PAL.wood);
    r(g, cx - 9, 7, 19, 14, PAL.outline);
    r(g, cx - 8, 8, 17, 12, PAL.wood);
    r(g, cx - 8, 8, 17, 2, PAL.woodHi);
    r(g, cx - 8, 13, 17, 1, PAL.outline);
    r(g, cx - 2, 4, 5, 3, PAL.outline);
    r(g, cx - 1, 5, 3, 1, 0xd8c08a);
  });
  // School bell on a post: brass bell under a little wooden hood.
  bake(scene, "scenery-bell", px, px, (g) => {
    r(g, cx - 9, n - 6, 19, 3, 0x000000, 0.2);
    r(g, cx - 2, 10, 2, n - 16, PAL.outline);
    r(g, cx - 1, 11, 1, n - 18, PAL.wood);
    r(g, cx - 6, 4, 13, 2, PAL.outline);
    r(g, cx - 5, 5, 11, 2, PAL.wood);
    r(g, cx - 5, 7, 11, 1, PAL.outline);
    r(g, cx - 4, 8, 9, 5, PAL.outline);
    r(g, cx - 3, 9, 7, 3, 0xc9a040);
    r(g, cx - 2, 9, 2, 1, 0xf0d890);
    r(g, cx - 4, 13, 9, 1, PAL.outline);
    r(g, cx - 1, 14, 3, 1, PAL.outline);
  });
  // June's marker for her brother: wooden cross in a ring of stones.
  bake(scene, "scenery-grave", px, px, (g) => {
    r(g, cx - 9, n - 6, 19, 3, 0x000000, 0.2);
    r(g, cx - 8, n - 8, 17, 3, PAL.dirtLo);
    for (const sx of [cx - 9, cx - 5, cx + 3, cx + 7]) {
      r(g, sx, n - 9, 3, 3, PAL.outline);
      r(g, sx, n - 9, 2, 2, PAL.stoneHi);
    }
    r(g, cx - 2, 4, 5, n - 11, PAL.outline);
    r(g, cx - 1, 5, 3, n - 13, PAL.wood);
    r(g, cx - 1, 5, 1, n - 13, PAL.woodHi);
    r(g, cx - 7, 8, 15, 5, PAL.outline);
    r(g, cx - 6, 9, 13, 3, PAL.wood);
    r(g, cx - 6, 9, 13, 1, PAL.woodHi);
    // a few wildflowers left at the foot
    r(g, cx - 4, n - 11, 1, 2, PAL.gold);
    r(g, cx + 4, n - 11, 1, 2, 0xe36a8c);
  });
}

// ───────────────────────── Gates and props ─────────────────────────

/** Cave mine mouth and Forest path arch, one tile each (52×52). */
export function makeGateTextures(scene: Phaser.Scene, tile: number): void {
  const n = Math.round(tile / U);
  const cx = Math.floor(n / 2);
  const ground = (g: G, base: number, speck: number, seed: number) => {
    r(g, 0, 0, n, n, base);
    const rand = rng(seed);
    for (let k = 0; k < 10; k++) r(g, Math.floor(rand() * n), Math.floor(rand() * n), 2, 1, speck);
  };
  const lantern = (g: G, x: number, y: number) => {
    r(g, x - 3, y - 3, 7, 7, PAL.gold, 0.22); // glow
    r(g, x, y - 3, 1, 2, PAL.outline);
    r(g, x - 1, y - 1, 3, 4, PAL.outline);
    r(g, x, y, 1, 2, PAL.gold);
  };

  // Mine adit: a rough rock shoulder with a ragged top, a timber-framed mouth
  // cut into it, rails running out, and spilled rubble in front.
  bake(scene, "jrpg-gate-cave", tile, tile, (g) => {
    ground(g, PAL.dust, PAL.dustLo, 3);
    const top = (x: number) => 1 + ((x * 5 + 2) % 4 === 0 ? 1 : 0) + (x <= 2 || x >= n - 3 ? 2 : 0);
    for (let x = 0; x < n; x++) {
      const t = top(x);
      r(g, x, t, 1, 9 - t, PAL.stoneLo);
      r(g, x, t, 1, 1, PAL.outline);
      if (x % 3 === 1) r(g, x, t + 1, 1, 2, PAL.stone);
    }
    r(g, 4, 3, 3, 1, PAL.stone);
    r(g, cx + 2, 4, 4, 1, PAL.stone);
    // mouth: widens as it goes down, dark at the back
    for (let y = 6; y < n; y++) {
      const hw = Math.min(6, 2 + Math.floor((y - 6) * 0.7));
      r(g, cx - hw - 1, y, 2 * hw + 2, 1, PAL.outline);
      r(g, cx - hw, y, 2 * hw, 1, y < 10 ? 0x1a1210 : 0x0f0a08);
    }
    // timber frame: two posts and a lintel
    for (const x of [cx - 8, cx + 6]) {
      r(g, x, 5, 3, n - 5, PAL.outline);
      r(g, x + 1, 6, 1, n - 7, PAL.wood);
      r(g, x + 1, 6, 1, 4, PAL.woodHi);
    }
    r(g, cx - 9, 4, 20, 2, PAL.outline);
    r(g, cx - 8, 5, 18, 1, PAL.woodHi);
    r(g, cx - 8, 6, 18, 1, PAL.wood);
    // rails + ties running out of the dark
    r(g, cx - 3, 11, 1, n - 11, PAL.stone);
    r(g, cx + 3, 11, 1, n - 11, PAL.stone);
    for (let y = 12; y < n; y += 3) r(g, cx - 4, y, 9, 1, PAL.woodLo);
    lantern(g, cx - 10, 10);
    lantern(g, cx + 9, 10);
    // rubble, and a few ore flecks in the spill
    r(g, 1, n - 4, 3, 2, PAL.stoneLo);
    r(g, 2, n - 3, 2, 1, PAL.stone);
    r(g, n - 4, n - 5, 3, 2, PAL.stone);
    r(g, n - 3, n - 3, 2, 1, PAL.stoneLo);
    r(g, cx - 5, n - 3, 1, 1, PAL.gold);
    r(g, cx + 4, n - 2, 1, 1, PAL.gold);
  });

  // Forest trail: pines on the hillside with a gap where the trail climbs in,
  // and a few stones along the verge. The signpost is its own upright sprite
  // (makeForestSignpost) so it stays upright when the gate turns.
  bake(scene, "jrpg-gate-forest", tile, tile, (g) => {
    ground(g, 0x86914b, PAL.grassLo, 17);
    // pinyon/juniper: dark, ragged conifer clumps on the hillside
    const bush = (x: number, y: number, w: number, h: number) => {
      if (w <= 0 || h <= 0) return;
      r(g, x, y, w, h, PAL.outline);
      r(g, x + 1, y + 1, w - 2, h - 2, 0x2f4a2a);
      for (let k = 1; k < w - 2; k += 3) r(g, x + k, y + 1, 1, h - 3, 0x3f6035);
      for (let k = 2; k < w - 2; k += 4) r(g, x + k, y + h - 3, 1, 1, 0x1f3320);
    };
    // thicket across the top, with the trail gap cx-3..cx+3
    bush(0, 0, cx - 3, 8);
    bush(cx + 4, 0, n - cx - 4, 8);
    bush(1, 7, cx - 5, 3);
    bush(cx + 5, 7, n - cx - 6, 3);
    // trail runs from the ridge down into town: dark edge, dirt, lighter centre
    r(g, cx - 3, 0, 7, n, PAL.dirt);
    r(g, cx - 2, 0, 5, n, PAL.dust);
    for (let y = 10; y < n; y += 4) r(g, cx - 1, y, 3, 1, PAL.dustLo);
    // verge stones and a bush at the bottom
    r(g, cx - 6, n - 6, 2, 2, PAL.stoneLo);
    r(g, cx + 4, n - 9, 2, 1, PAL.stone);
    r(g, 1, n - 5, 4, 3, PAL.grassLo);
    r(g, 2, n - 6, 3, 1, PAL.grass);
  });
}

/**
 * Upright signpost for the Forest trail: a post with a plank board on top,
 * the board pointing left (the trail side). 16x30 px.
 */
export function makeForestSignpost(scene: Phaser.Scene): string {
  return bake(scene, "jrpg-signpost-forest", 16, 30, (g) => {
    r(g, 3, 6, 2, 12, PAL.outline);
    r(g, 4, 6, 1, 11, PAL.wood);
    r(g, 1, 0, 9, 6, PAL.outline);
    r(g, 2, 1, 7, 4, PAL.woodHi);
    r(g, 3, 2, 5, 1, PAL.wood);
    r(g, 3, 4, 3, 1, PAL.wood);
    r(g, 0, 2, 2, 2, PAL.outline);
  });
}

/** Wanted board prop: two posts, plank board, bandit poster and a star notice (40×44). */
/**
 * Porch lantern hung by the barkeeper: iron wall bracket, short chain, caged
 * lantern with a warm lit glass. Display size 28x36 (set by the scene).
 */
export function makePorchLanternTexture(scene: Phaser.Scene): void {
  bake(scene, "prop-porch-lantern", 28, 36, (g) => {
    // shadow on the boards
    r(g, 3, 17, 8, 1, 0x000000, 0.22);
    // wall bracket: plank backing + iron arm
    r(g, 0, 0, 2, 9, PAL.woodLo);
    r(g, 0, 0, 1, 9, PAL.wood);
    r(g, 2, 1, 6, 1, PAL.outline);
    r(g, 2, 2, 5, 1, 0x4a4a52);
    r(g, 7, 2, 1, 1, PAL.outline);
    // chain
    r(g, 6, 3, 1, 3, PAL.outline);
    r(g, 6, 3, 1, 1, 0x6a6a72);
    // lantern cap
    r(g, 3, 6, 6, 1, PAL.outline);
    r(g, 4, 5, 4, 1, 0x3a3a42);
    r(g, 2, 7, 8, 1, PAL.outline);
    r(g, 3, 7, 6, 1, 0x4a4a52);
    // glowing glass body
    r(g, 3, 8, 6, 7, PAL.outline);
    r(g, 4, 9, 4, 5, PAL.gold);
    r(g, 4, 9, 2, 5, 0xffe49a);
    r(g, 5, 10, 1, 3, 0xfff4c8);
    // iron cage bars
    r(g, 5, 8, 1, 7, 0x3a3a42);
    r(g, 3, 11, 6, 1, 0x3a3a42);
    // base + finial
    r(g, 2, 15, 8, 1, PAL.outline);
    r(g, 3, 16, 6, 1, 0x4a4a52);
    r(g, 5, 17, 2, 1, PAL.outline);
  });
}

export function makeWantedBoardTexture(scene: Phaser.Scene): void {
  bake(scene, "prop-wanted", 40, 44, (g) => {
    r(g, 3, 19, 14, 2, 0x000000, 0.2);
    for (const x of [3, 15]) {
      r(g, x, 10, 3, 12, PAL.outline);
      r(g, x + 1, 11, 1, 10, PAL.wood);
    }
    box(g, 1, 1, 18, 14, PAL.woodHi);
    r(g, 2, 5, 16, 1, PAL.woodLo);
    r(g, 2, 10, 16, 1, PAL.woodLo);
    // big poster: bandit face
    r(g, 3, 2, 8, 11, PAL.outline);
    r(g, 4, 3, 6, 9, PAL.cream);
    r(g, 4, 3, 6, 1, PAL.red); // WANTED bar
    r(g, 4, 5, 6, 1, PAL.outline); // hat brim
    r(g, 5, 4, 4, 1, PAL.outline); // hat crown
    r(g, 5, 6, 4, 2, 0xd9a87a); // face
    r(g, 5, 8, 4, 2, PAL.red); // bandana
    r(g, 6, 6, 1, 1, PAL.outline);
    r(g, 8, 6, 1, 1, PAL.outline);
    r(g, 5, 11, 4, 1, PAL.woodLo); // reward scrawl
    // small star notice
    r(g, 12, 3, 5, 6, PAL.outline);
    r(g, 13, 4, 3, 4, PAL.cream);
    r(g, 14, 4, 1, 3, PAL.red);
    r(g, 13, 5, 3, 1, PAL.red);
    // torn scrap
    r(g, 13, 10, 4, 3, PAL.cream);
    r(g, 13, 10, 4, 1, PAL.outline);
  });
}

// ───────────────────────── Characters ─────────────────────────

export interface CharLook {
  skin: number;
  hat: number;
  /** Hat band colour. */
  band: number;
  coat: number;
  /** Bandana / scarf at the neck. */
  scarf: number;
  pants: number;
  /** Extra brim width in art pixels per side (0 default). */
  brim?: number;
  /** Draw a tall crown (trader). */
  tall?: boolean;
  /** Leather apron over the coat (smith). */
  apron?: number;
  /** Holster + gun belt (player). */
  gun?: boolean;
  /** Hair colour (no hat on top of ears). */
  hair?: number;
  /** Long skirt colour, from the waist to the boots (teacher). */
  skirt?: number;
  /** Hair gathered in a bun at the back of the head. */
  bun?: boolean;
  /** A book or slate held at the side, colour of its cover. */
  book?: number;
  /** Child proportions: big head, tiny body, no hat (hat colour = cap/bow accent). */
  kid?: boolean;
}

export type CharDir = "down" | "up" | "left";

/** Texture key for one frame. Down/idle keeps the plain base key. */
export function charFrameKey(base: string, dir: CharDir, frame: number): string {
  return dir === "down" && frame === 0 ? base : `${base}~${dir}${frame}`;
}

/**
 * Draw one frame of a chibi JRPG character. `dir` is the way it faces (right =
 * left mirrored by the caller); `frame` 0 = standing, 1/2 = the two steps of a
 * walk. Step frames sit one art pixel lower (contact pose) and swing arms/legs.
 */
function drawCharFrame(
  g: G,
  wPx: number,
  hPx: number,
  look: CharLook,
  dir: CharDir,
  frame: number,
): void {
  const W = wPx / U;
  const H = hPx / U;
  const cx = Math.floor(W / 2);
  const side = dir === "left";
  const back = dir === "up";
  if (look.kid) {
    drawKidFrame(g, W, H, look, dir, frame);
    return;
  }
  const drop = frame === 0 ? 0 : 1;
  const sgn = frame === 1 ? -1 : frame === 2 ? 1 : 0; // which foot leads
  const bodyW = side ? 7 : 10;
  const bx = cx - Math.floor(bodyW / 2);
  const footY = H - 3;
  r(g, cx - 6, H - 2, 12, 2, 0x000000, 0.22);

  // legs / boots
  const boot = (x: number, lift: number, w = 4) => {
    r(g, x, footY - lift, w, 3, PAL.outline);
    r(g, x + 1, footY - lift, w - 2, 2, shade(look.pants, 0.7));
  };
  if (side) {
    // stride: front foot forward (west), back foot behind
    const f = sgn === 0 ? 0 : 3;
    boot(cx - 2 - (sgn === -1 ? f : sgn === 1 ? -f : 0), sgn === 1 ? 1 : 0, 4);
    boot(cx - 2 + (sgn === -1 ? f : sgn === 1 ? -f : 0), sgn === -1 ? 1 : 0, 4);
    r(g, cx - 3, footY - 3, 6, 3, PAL.outline);
    r(g, cx - 2, footY - 3, 4, 2, look.pants);
  } else {
    boot(cx - 4, sgn === -1 ? 1 : 0);
    boot(cx + 1, sgn === 1 ? 1 : 0);
    r(g, cx - 4, footY - 3, 8, 3, PAL.outline);
    r(g, cx - 3, footY - 3, 6, 2, look.pants);
    r(g, cx, footY - 3, 1, 2, shade(look.pants, 0.75));
  }

  // body
  const by = footY - 10 + drop;
  r(g, bx, by, bodyW, 8, PAL.outline);
  r(g, bx + 1, by + 1, bodyW - 2, 6, look.coat);
  r(g, bx + 1, by + 1, 1, 6, shade(look.coat, 1.2));
  r(g, bx + bodyW - 2, by + 1, 1, 6, shade(look.coat, 0.8));
  if (!side && !back) r(g, cx, by + 1, 1, 6, shade(look.coat, 0.75));
  if (back) {
    r(g, bx + 2, by + 2, bodyW - 4, 1, shade(look.coat, 0.85));
    r(g, bx + 2, by + 5, bodyW - 4, 1, shade(look.coat, 0.85));
  }
  if (look.apron !== undefined && !back) {
    const aw = side ? 3 : 6;
    r(g, cx - Math.floor(aw / 2) - (side ? 1 : 0), by + 2, aw, 6, PAL.outline);
    r(g, cx - Math.floor(aw / 2) + 1 - (side ? 1 : 0), by + 3, aw - 2, 4, look.apron);
  }
  if (look.gun) {
    r(g, bx + 1, by + 5, bodyW - 2, 1, PAL.outline);
    if (!side) {
      r(g, bx + bodyW - 1, by + 4, 2, 4, PAL.outline);
      r(g, bx + bodyW, by + 5, 1, 2, PAL.woodLo);
    } else {
      r(g, bx + bodyW - 2, by + 4, 3, 4, PAL.outline);
    }
    if (!back && !side) r(g, cx - 1, by + 5, 2, 1, PAL.gold);
  }

  if (look.skirt !== undefined) {
    const top = by + 7;
    const bottom = footY - 1;
    r(g, bx - 2, top, bodyW + 4, bottom - top, PAL.outline);
    r(g, bx - 1, top + 1, bodyW + 2, bottom - top - 2, look.skirt);
    r(g, bx - 1, top + 1, 1, bottom - top - 2, shade(look.skirt, 1.25));
    if (!side && !back) r(g, cx, top + 1, 1, bottom - top - 2, shade(look.skirt, 0.8));
  }
  if (look.book !== undefined && !back && !side) {
    r(g, bx + bodyW, by + 6, 3, 4, PAL.outline);
    r(g, bx + bodyW + 1, by + 6, 2, 3, look.book);
    r(g, bx + bodyW + 1, by + 6, 2, 1, shade(look.book, 1.3));
  }

  // arms swing opposite the leading foot
  const arm = (x: number, dy: number) => {
    r(g, x, by + 1 + dy, 2, 6, PAL.outline);
    r(g, x, by + 2 + dy, 2, 4, look.coat);
    r(g, x, by + 6 + dy, 2, 2, PAL.outline);
    r(g, x, by + 6 + dy, 2, 1, look.skin);
  };
  if (side) {
    arm(cx - 1, sgn === 0 ? 0 : sgn === -1 ? 1 : -1);
  } else {
    arm(bx - 2, sgn === -1 ? -1 : sgn === 1 ? 1 : 0);
    arm(bx + bodyW, sgn === -1 ? 1 : sgn === 1 ? -1 : 0);
  }

  // scarf
  if (!back) {
    r(g, cx - 3, by - 1, 6, 2, PAL.outline);
    r(g, cx - 2, by - 1, 4, 1, look.scarf);
    r(g, cx - 1, by, 2, 1, shade(look.scarf, 0.8));
  }

  // head
  const hy = by - 8;
  const hair = look.hair ?? shade(look.hat, 0.7);
  if (side) {
    r(g, cx - 5, hy, 9, 8, PAL.outline);
    r(g, cx - 4, hy + 1, 7, 6, look.skin);
    r(g, cx - 4, hy + 1, 7, 1, shade(look.skin, 1.1));
    r(g, cx + 1, hy + 1, 2, 6, hair); // back of head
    r(g, cx - 3, hy + 3, 1, 2, PAL.outline); // eye
    r(g, cx - 5, hy + 4, 1, 2, look.skin); // nose
    r(g, cx - 3, hy + 6, 2, 1, shade(look.skin, 0.7));
  } else if (back) {
    r(g, cx - 5, hy, 10, 8, PAL.outline);
    r(g, cx - 4, hy + 1, 8, 6, hair);
    r(g, cx - 4, hy + 1, 8, 1, shade(hair, 1.25));
    r(g, cx - 4, hy + 6, 8, 1, shade(look.skin, 0.9)); // neck
  } else {
    r(g, cx - 5, hy, 10, 8, PAL.outline);
    r(g, cx - 4, hy + 1, 8, 6, look.skin);
    r(g, cx - 4, hy + 1, 8, 1, shade(look.skin, 1.1));
    r(g, cx + 3, hy + 2, 1, 5, shade(look.skin, 0.85));
    r(g, cx - 2, hy + 3, 1, 2, PAL.outline);
    r(g, cx + 1, hy + 3, 1, 2, PAL.outline);
    r(g, cx - 1, hy + 6, 2, 1, shade(look.skin, 0.7));
    if (look.hair !== undefined) {
      r(g, cx - 5, hy + 1, 1, 4, look.hair);
      r(g, cx + 4, hy + 1, 1, 4, look.hair);
    }
  }

  // hat (brim leans forward in side view)
  const brim = look.brim ?? 0;
  const crownH = look.tall ? 4 : 3;
  const sx = side ? -1 : 0;
  r(g, cx - 7 - brim + sx, hy - 1, 14 + brim * 2, 3, PAL.outline);
  r(g, cx - 6 - brim + sx, hy, 12 + brim * 2, 1, look.hat);
  r(g, cx - 6 - brim + sx, hy - 1, 3, 1, shade(look.hat, 1.2));
  r(g, cx - 4 + (side ? 0 : 0), hy - 1 - crownH, 8, crownH + 1, PAL.outline);
  r(g, cx - 3, hy - crownH, 6, crownH, look.hat);
  r(g, cx - 3, hy - crownH, 2, crownH - 1, shade(look.hat, 1.2));
  r(g, cx - 3, hy - 2, 6, 1, look.band);
  r(g, cx - 3, hy - crownH, 6, 1, shade(look.hat, 0.85));
  if (look.bun && (back || side)) {
    const hair2 = look.hair ?? shade(look.hat, 0.7);
    const hy2 = by - 8;
    r(g, cx - 2, hy2 - 2, 4, 3, PAL.outline);
    r(g, cx - 1, hy2 - 2, 2, 2, hair2);
  }
}

/** Child: oversized round head, bare hair, tiny body and legs. */
function drawKidFrame(
  g: G,
  W: number,
  H: number,
  look: CharLook,
  dir: CharDir,
  frame: number,
): void {
  const cx = Math.floor(W / 2);
  const side = dir === "left";
  const back = dir === "up";
  const sgn = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  const bob = frame === 0 ? 0 : 1;
  const hair = look.hair ?? 0x4a2c18;
  r(g, cx - 5, H - 2, 10, 2, 0x000000, 0.22);
  // legs
  const legY = H - 5 - bob;
  const leg = (x: number, lift: number) => {
    r(g, x, legY - lift, 2, 4 + lift, PAL.outline);
    r(g, x, legY - lift, 2, 2 + lift, look.pants);
  };
  if (side) {
    leg(cx - 1 + (sgn === -1 ? -2 : sgn === 1 ? 1 : 0), sgn === 1 ? 1 : 0);
    leg(cx - 1 + (sgn === -1 ? 1 : sgn === 1 ? -2 : 1), sgn === -1 ? 1 : 0);
  } else {
    leg(cx - 3, sgn === -1 ? 1 : 0);
    leg(cx + 1, sgn === 1 ? 1 : 0);
  }
  // body
  const by = H - 11 - bob;
  const bw = side ? 5 : 7;
  const bx = cx - Math.floor(bw / 2);
  r(g, bx, by, bw, 6, PAL.outline);
  r(g, bx + 1, by + 1, bw - 2, 4, look.coat);
  r(g, bx + 1, by + 1, 1, 4, shade(look.coat, 1.2));
  if (!side && !back) r(g, cx - 1, by + 4, 3, 1, look.scarf);
  // arms
  if (!side) {
    r(g, bx - 1, by + 1 + (sgn === 1 ? 1 : 0), 1, 4, look.coat);
    r(g, bx + bw, by + 1 + (sgn === -1 ? 1 : 0), 1, 4, look.coat);
    r(g, bx - 1, by + 5, 1, 1, look.skin);
    r(g, bx + bw, by + 5, 1, 1, look.skin);
  } else {
    r(g, cx - 1, by + 1 + (sgn === 0 ? 0 : sgn === -1 ? 1 : -1), 2, 4, look.coat);
    r(g, cx - 1, by + 5, 2, 1, look.skin);
  }
  // big head
  const hy = by - 9;
  const hw = side ? 9 : 10;
  const hx = cx - Math.floor(hw / 2);
  r(g, hx, hy, hw, 10, PAL.outline);
  r(g, hx + 1, hy + 1, hw - 2, 8, look.skin);
  r(g, hx + 1, hy + 1, hw - 2, 1, shade(look.skin, 1.1));
  if (back) {
    r(g, hx + 1, hy + 1, hw - 2, 8, hair);
    r(g, hx + 1, hy + 1, hw - 2, 1, shade(hair, 1.25));
  } else {
    // hair cap + fringe
    r(g, hx + 1, hy + 1, hw - 2, 3, hair);
    r(g, hx + 1, hy + 1, hw - 2, 1, shade(hair, 1.25));
    r(g, hx + 1, hy + 4, 2, 2, hair);
    if (!side) r(g, hx + hw - 3, hy + 4, 2, 2, hair);
    if (side) r(g, hx + hw - 4, hy + 3, 3, 5, hair);
    // eyes sit low (baby-face) + blush
    if (side) {
      r(g, hx + 2, hy + 6, 1, 2, PAL.outline);
      r(g, hx + 2, hy + 8, 2, 1, 0xe08a7a);
    } else {
      r(g, cx - 3, hy + 6, 2, 2, PAL.outline);
      r(g, cx + 1, hy + 6, 2, 2, PAL.outline);
      r(g, cx - 4, hy + 8, 2, 1, 0xe08a7a);
      r(g, cx + 2, hy + 8, 2, 1, 0xe08a7a);
    }
  }
  // accent: bow / cap tuft in the hat colour
  r(g, cx + (side ? 1 : 2), hy - 1, 3, 2, PAL.outline);
  r(g, cx + (side ? 1 : 2) + 1, hy - 1, 2, 1, look.hat);
}

/**
 * Chibi JRPG sprite sheet as separate textures: 3 directions (down, up, left;
 * right = mirrored left) × 3 frames (stand, step, step). Base key = down/stand.
 */
export function makeCharacterTexture(
  scene: Phaser.Scene,
  key: string,
  wPx: number,
  hPx: number,
  look: CharLook,
): void {
  for (const dir of ["down", "up", "left"] as const) {
    for (let f = 0; f < 3; f++) {
      bake(scene, charFrameKey(key, dir, f), wPx, hPx, (g) =>
        drawCharFrame(g, wPx, hPx, look, dir, f),
      );
    }
  }
}

/**
 * Drive a sprite's walk animation from how it actually moves: direction from
 * its position change, a 4-beat step cycle while moving, standing frame when
 * still. Works for the player, townsfolk and anything else that moves.
 * Sprites without frame textures are left alone.
 */
export function attachWalkAnim(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite,
  base: string,
): void {
  if (!scene.textures.exists(charFrameKey(base, "left", 1))) return;
  let lx = sprite.x;
  let ly = sprite.y;
  let dir: CharDir = "down";
  let flip = false;
  let t = 0;
  const beat = [1, 0, 2, 0];
  const onUpdate = (_time: number, delta: number) => {
    if (!sprite.active) return;
    const dx = sprite.x - lx;
    const dy = sprite.y - ly;
    lx = sprite.x;
    ly = sprite.y;
    const speed = (Math.hypot(dx, dy) / Math.max(1, delta)) * 1000;
    const moving = speed > 12 && speed < 500;
    let frame = 0;
    if (moving) {
      if (Math.abs(dx) > Math.abs(dy)) {
        dir = "left";
        flip = dx > 0;
      } else {
        dir = dy < 0 ? "up" : "down";
        flip = false;
      }
      t += delta;
      frame = beat[Math.floor(t / 120) % 4]!;
    } else {
      t = 0;
    }
    const key = charFrameKey(base, dir, frame);
    if (sprite.texture.key !== key) sprite.setTexture(key);
    if (sprite.flipX !== flip) sprite.setFlipX(flip);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  sprite.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
  });
}

/** Player + town NPC sprites. Keys match the legacy block-art keys so they replace it. */
export function makeCharacterTextures(scene: Phaser.Scene): void {
  const SK = 0xe0b48a;
  makeCharacterTexture(scene, "player", 32, 52, {
    skin: SK, hat: 0xd8c08a, band: 0x8a3a2a, coat: 0x8a6a3a, scarf: 0x3a6aa8,
    pants: 0x4a4e6a, gun: true,
  });
  makeCharacterTexture(scene, "npc-builder", 40, 52, {
    skin: 0xd9a87a, hat: 0x5a3a22, band: 0xd4a017, coat: 0x6b4f2a, scarf: 0xb85c38,
    pants: 0x3d2a1a,
  });
  makeCharacterTexture(scene, "npc-rust", 40, 52, {
    skin: 0xc79a70, hat: 0x2a2a2a, band: 0xc45a48, coat: 0x9a4a2a, scarf: 0xe8c070,
    pants: 0x2e2118, brim: 2,
  });
  // Mae: grey hair under a plum bonnet, plum shawl, blue apron (campfire keeper).
  // Mae: a cream shawl over the plum coat so she reads apart from the Smith and Trader.
  makeCharacterTexture(scene, "npc-mae", 40, 52, {
    skin: 0xe2b896, hat: 0x6a3a6a, band: 0xe8d8b0, coat: 0x7a4a6a, scarf: 0xe8d8b0,
    pants: 0x3a3048, apron: 0x3a6aa8, hair: 0x9a9a9a,
  });
  makeCharacterTexture(scene, "npc-cal", 40, 52, {
    skin: 0xe0b48a, hat: 0x6b542e, band: 0x4a3420, coat: 0x5f7a52, scarf: 0xa8432a,
    pants: 0x4a3a2a, hair: 0xa8602a,
  });
  makeCharacterTexture(scene, "npc-smith", 40, 52, {
    skin: 0xb88a68, hat: 0x3a3a44, band: 0x8a9098, coat: 0x3a3a40, scarf: 0xb8432a,
    pants: 0x2e2a28, apron: 0x6a3a22, hair: 0x2a1c12,
  });
  makeCharacterTexture(scene, "npc-trader", 40, 52, {
    skin: 0xd9a87a, hat: 0x2c3e5a, band: 0xb8432a, coat: 0xe0d2a8, scarf: 0x2c3e5a,
    pants: 0x5a4a3a, tall: true,
  });
  makeCharacterTexture(scene, "npc-passer", 40, 52, {
    skin: 0xd0a07a, hat: 0x8a7050, band: 0x5a4030, coat: 0x8a8070, scarf: 0x7a5c3a,
    pants: 0x4a3a2c,
  });
  // Resident families (data/families.ts): spouses in bonnets + long skirts, kids smaller.
  makeCharacterTexture(scene, "npc-spouse-a", 40, 52, {
    skin: 0xd9a87a, hat: 0x8a3a3a, band: 0xe8d8b0, coat: 0x9a5a6a, scarf: 0xe8d8b0,
    pants: 0x5a3a4a, hair: 0x6a3a22,
  });
  makeCharacterTexture(scene, "npc-spouse-b", 40, 52, {
    skin: 0xe0b48a, hat: 0x3a5a6a, band: 0xd4a05a, coat: 0x7a8a9a, scarf: 0xd4a05a,
    pants: 0x3a3a4a, hair: 0x2a1c12,
  });
  // Miss Hale, the schoolteacher (data/campResidents.ts): long blue skirt, fitted
  // bodice with a cream collar, dark bonnet over a hair bun, a red book in hand.
  makeCharacterTexture(scene, "npc-hale", 40, 52, {
    skin: 0xf0c8a0, hat: 0x3a2a2a, band: 0xf0e8d0, coat: 0x4a6a8a, scarf: 0xf0e8d0,
    pants: 0x3a3a48, hair: 0x5a3a20, skirt: 0x2e4a6e, bun: true, book: 0x8a2a1a,
  });
  // June, the rider's sister (data/campResidents.ts): dusty trail clothes, red bandana
  // at the neck, straw hat with a faded band, dark braids under it.
  makeCharacterTexture(scene, "npc-june", 40, 52, {
    skin: 0xe6b890, hat: 0xc8b070, band: 0x8a4a2a, coat: 0x8a6a48, scarf: 0xb8432a,
    pants: 0x4a3a2a, hair: 0x5a2e14,
  });
  // Lars Larsen, the mine boss (story beat 8, not spawned yet): black duster, dark hat, grey hair.
  makeCharacterTexture(scene, "npc-lars", 40, 52, {
    skin: 0xd0a078, hat: 0x1e1e24, band: 0x6a1e1e, coat: 0x2a2a32, scarf: 0x6a1e1e,
    pants: 0x222228, brim: 1, hair: 0x9a9a9a,
  });
  // The hermit: wide straw hat, grey beard, patched green-grey coat.
  makeCharacterTexture(scene, "npc-hermit", 40, 52, {
    skin: 0xc79a70, hat: 0x8a7248, band: 0x4a3a22, coat: 0x56624a, scarf: 0xb0a898,
    pants: 0x4a4030, hair: 0xb8b8b0, brim: 2,
  });
  // Barkeeper: black waistcoat, white shirt and bow, white apron, dark bowler.
  makeCharacterTexture(scene, "npc-barkeep", 40, 52, {
    skin: 0xd9a87a, hat: 0x222222, band: 0xd4a017, coat: 0x2a2a30, scarf: 0xe8e0d0,
    pants: 0x3a3028, apron: 0xe8e0d0, hair: 0x3a2a1a,
  });
  // Builder's hammer (handle bottom = grip; swings around it while building).
  bake(scene, "jrpg-hammer", 16, 20, (g) => {
    r(g, 3, 3, 2, 7, PAL.outline);
    r(g, 3, 3, 1, 7, PAL.woodHi);
    r(g, 4, 3, 1, 7, PAL.woodLo);
    r(g, 0, 0, 8, 4, PAL.outline);
    r(g, 1, 1, 6, 2, PAL.stone);
    r(g, 1, 1, 6, 1, PAL.stoneHi);
  });
  makeCharacterTexture(scene, "npc-kid-a", 26, 38, {
    kid: true, skin: 0xd9a87a, hat: 0x6b542e, band: 0x3a2a1a, coat: 0x6a8a4a, scarf: 0xb85c38,
    pants: 0x3a3028, hair: 0x4a2c18,
  });
  makeCharacterTexture(scene, "npc-kid-b", 26, 38, {
    kid: true, skin: 0xe6b890, hat: 0xc8a878, band: 0x8a3a2a, coat: 0xb8a070, scarf: 0x3a6aa8,
    pants: 0x4a4a5a, hair: 0xa8602a,
  });
}

// ───────────────────────── Cave ─────────────────────────

/** Cave floor + rock wall tiles (36px dungeon tile), chest, exit ladder, enemies. */
export function makeCaveTextures(scene: Phaser.Scene, tile = 36): void {
  const n = Math.round(tile / U);
  bake(scene, "jrpg-cave-floor", tile, tile, (g) => {
    const rand = rng(41);
    r(g, 0, 0, n, n, 0x6b4e3a);
    for (let k = 0; k < 14; k++) r(g, Math.floor(rand() * (n - 1)), Math.floor(rand() * (n - 1)), 1, 1, 0x7d5d46);
    for (let k = 0; k < 9; k++) r(g, Math.floor(rand() * (n - 2)), Math.floor(rand() * (n - 1)), 2, 1, 0x5a4030);
    // a pebble
    r(g, 5, 11, 3, 2, 0x4a3828);
    r(g, 5, 11, 2, 1, 0x8a8074);
  });
  bake(scene, "jrpg-cave-wall", tile, tile, (g) => {
    r(g, 0, 0, n, n, PAL.outline);
    const block = (x: number, y: number, w: number, h: number, c: number) => {
      r(g, x, y, w, h, c);
      r(g, x, y, w, 1, shade(c, 1.25));
      r(g, x, y, 1, h, shade(c, 1.12));
      r(g, x, y + h - 1, w, 1, shade(c, 0.7));
    };
    block(1, 1, 8, 7, 0x4e4038);
    block(10, 1, 7, 5, 0x584a40);
    block(1, 9, 5, 8, 0x584a40);
    block(7, 9, 10, 8, 0x4a3c34);
    block(10, 7, 7, 1, 0x3a2e28);
  });
  bake(scene, "chest", 24, 24, (g) => {
    r(g, 1, 10, 10, 2, 0x000000, 0.25);
    box(g, 1, 4, 10, 7, PAL.wood);
    box(g, 1, 2, 10, 4, PAL.woodHi);
    r(g, 2, 3, 8, 1, shade(PAL.woodHi, 1.2));
    r(g, 3, 2, 1, 9, PAL.stoneLo);
    r(g, 8, 2, 1, 9, PAL.stoneLo);
    r(g, 5, 6, 2, 3, PAL.gold);
    r(g, 6, 7, 1, 1, PAL.outline);
  });
  bake(scene, "jrpg-exit", 28, 28, (g) => {
    r(g, 1, 1, 12, 12, PAL.outline);
    r(g, 2, 2, 10, 10, 0xf2e6b0); // daylight above
    r(g, 4, 4, 6, 8, 0xffffff, 0.5);
    for (const x of [3, 10]) r(g, x, 1, 1, 13, PAL.wood);
    for (let y = 3; y < 13; y += 3) r(g, 3, y, 8, 1, PAL.woodHi);
    r(g, 1, 12, 12, 2, PAL.outline);
  });
  for (const f of [0, 1]) bake(scene, f ? "enemy-coyote~1" : "enemy-coyote", 28, 28, (g) => {
    r(g, 1, 11, 12, 2, 0x000000, 0.22);
    // tail
    r(g, 0, 4, 3, 4, PAL.outline);
    r(g, 1, 4, 2, 3, 0xb08050);
    // body
    r(g, 2, 5, 8, 6, PAL.outline);
    r(g, 3, 6, 6, 4, 0x9a6840);
    r(g, 3, 6, 6, 1, 0xb88858);
    // legs
    for (const x of f ? [4, 7] : [3, 8]) r(g, x, 10, 2, 3, PAL.outline);
    // head + ears + snout
    r(g, 9, 3, 5, 6, PAL.outline);
    r(g, 10, 4, 3, 4, 0xa87848);
    r(g, 9, 1, 2, 3, PAL.outline);
    r(g, 12, 1, 2, 3, PAL.outline);
    r(g, 13, 6, 1, 2, PAL.outline);
    r(g, 12, 5, 1, 1, 0xffe08a); // eye
    r(g, 13, 6, 1, 1, PAL.red);
  });
  for (const f of [0, 1]) bake(scene, f ? "enemy-bandit~1" : "enemy-bandit", 28, 28, (g) => {
    r(g, 3, 12, 8, 2, 0x000000, 0.22);
    // boots + legs
    r(g, f ? 3 : 4, 11, 3, 3, PAL.outline);
    r(g, f ? 9 : 8, f ? 10 : 11, 3, f ? 2 : 3, PAL.outline);
    r(g, 4, 9, 6, 3, PAL.outline);
    r(g, 5, 9, 4, 2, 0x2a2a32);
    // coat
    r(g, 3, 5, 8, 6, PAL.outline);
    r(g, 4, 6, 6, 4, 0x6b3030);
    r(g, 4, 6, 1, 4, 0x8a4040);
    // head with mask
    r(g, 4, 1, 6, 5, PAL.outline);
    r(g, 5, 2, 4, 3, 0xd9a87a);
    r(g, 5, 4, 4, 2, PAL.red); // bandana mask
    r(g, 5, 3, 1, 1, PAL.outline);
    r(g, 8, 3, 1, 1, PAL.outline);
    // hat
    r(g, 2, 1, 10, 2, PAL.outline);
    r(g, 3, 1, 8, 1, 0x3a2a22);
    r(g, 5, -0, 4, 1, PAL.outline);
  });
}

// ───────────────────────── Boss, Forest, pad, creek, menu icons ─────────────────────────

/** Bandit-king boss (48×48): big red coat, gold-trimmed hat, star badge. */
/** Campfire: a stone ring, crossed logs and three flame layers. Two frames flicker. */
function campfireLine(g: G, x0: number, y0: number, x1: number, y1: number, color: number): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    r(g, x, y, 2, 2, color);
  }
}

export function makeCampfireTextures(scene: Phaser.Scene): void {
  const stones = [
    [4, 11], [6, 7], [10, 5], [14, 5], [18, 7], [20, 11], [18, 15], [14, 17], [10, 17], [6, 15],
  ];
  for (const f of [0, 1]) bake(scene, f ? "jrpg-campfire~1" : "jrpg-campfire", 48, 48, (g) => {
    // ground scorch under the ring
    r(g, 5, 11, 14, 9, 0x2a1a10, 0.5);
    // stone ring: dark base, light top
    for (const [x, y] of stones) {
      r(g, x, y, 4, 3, PAL.outline);
      r(g, x, y, 4, 1, PAL.stoneHi);
      r(g, x + 1, y + 1, 2, 1, PAL.stone);
    }
    // crossed logs
    campfireLine(g, 7, 15, 17, 10, PAL.outline);
    campfireLine(g, 7, 10, 17, 15, PAL.outline);
    campfireLine(g, 8, 15, 16, 10, 0x6b3a1a);
    campfireLine(g, 8, 10, 16, 15, 0x5a2e14);
    // flames rise from the logs; the tip wobbles between frames
    const sway = f ? 1 : 0;
    const flame = (cx: number, base: number, h: number, half: number, color: number): void => {
      for (let k = 0; k < h; k++) {
        const w = Math.max(0, Math.round(half * (1 - k / h)));
        const off = k >= h - 2 ? sway * (k % 2 === 0 ? 1 : -1) : 0;
        if (w > 0) r(g, cx - w + off, base - k, w * 2, 1, color);
        else r(g, cx + off, base - k, 1, 1, color);
      }
    };
    flame(12, 12, 9, 4, 0xd8401a);
    flame(12, 11, 7, 3, 0xff7a1a);
    flame(12, 10, 4, 1, 0xffe08a);
  });
}

/** Lars Larsen, floor 12 boss: the same 48px boss frame in a black duster, dark hat and grey hair. */
export function makeLarsBossTexture(scene: Phaser.Scene): void {
  const duster = 0x2a2a32;
  const dusterHi = 0x3c3c46;
  const dusterLo = 0x1c1c22;
  for (const f of [0, 1]) bake(scene, f ? "enemy-lars~1" : "enemy-lars", 48, 48, (g) => {
    r(g, 3, 21, 18, 3, 0x000000, 0.25);
    // boots
    r(g, f ? 5 : 6, 19, 6, 5, PAL.outline);
    r(g, f ? 14 : 13, f ? 18 : 19, 6, f ? 4 : 5, PAL.outline);
    // long duster coat
    r(g, 3, 9, 18, 14, PAL.outline);
    r(g, 4, 10, 16, 12, duster);
    r(g, 4, 10, 2, 12, dusterHi);
    r(g, 18, 10, 2, 12, dusterLo);
    r(g, 11, 10, 2, 12, dusterLo);
    r(g, 4, 17, 16, 1, PAL.outline); // belt
    r(g, 11, 17, 2, 2, PAL.gold);
    // arms
    for (const x of [0, 21]) {
      r(g, x, 10, 3, 9, PAL.outline);
      r(g, x + (x === 0 ? 1 : 0), 11, 2, 6, duster);
      r(g, x, 17, 3, 3, PAL.outline);
      r(g, x + 1, 17, 1, 2, 0xd0a078);
    }
    // head, grey hair at the sides, dark red neck cloth
    r(g, 6, 3, 12, 8, PAL.outline);
    r(g, 7, 4, 10, 6, 0xd0a078);
    r(g, 6, 4, 1, 6, 0x9a9a9a);
    r(g, 17, 4, 1, 6, 0x9a9a9a);
    r(g, 7, 7, 10, 3, 0x6a1e1e);
    r(g, 9, 5, 2, 2, PAL.outline);
    r(g, 13, 5, 2, 2, PAL.outline);
    r(g, 9, 5, 1, 1, 0xd8e0e8);
    r(g, 13, 5, 1, 1, 0xd8e0e8);
    // dark hat with a red band
    r(g, 3, 2, 18, 3, PAL.outline);
    r(g, 4, 3, 16, 1, 0x1e1e24);
    r(g, 7, 0, 10, 3, PAL.outline);
    r(g, 8, 0, 8, 2, 0x1e1e24);
    r(g, 8, 2, 8, 1, 0x6a1e1e);
  });
}

export function makeBossTexture(scene: Phaser.Scene): void {
  for (const f of [0, 1]) bake(scene, f ? "enemy-boss~1" : "enemy-boss", 48, 48, (g) => {
    r(g, 3, 21, 18, 3, 0x000000, 0.25);
    // boots
    r(g, f ? 5 : 6, 19, 6, 5, PAL.outline);
    r(g, f ? 14 : 13, f ? 18 : 19, 6, f ? 4 : 5, PAL.outline);
    // coat
    r(g, 3, 9, 18, 12, PAL.outline);
    r(g, 4, 10, 16, 10, 0x8b2020);
    r(g, 4, 10, 2, 10, 0xa83a3a);
    r(g, 18, 10, 2, 10, 0x6a1818);
    r(g, 11, 10, 2, 10, 0x6a1818);
    r(g, 4, 17, 16, 1, PAL.outline); // belt
    r(g, 11, 17, 2, 2, PAL.gold);
    // star badge
    r(g, 6, 12, 4, 4, PAL.outline);
    r(g, 7, 12, 2, 4, PAL.gold);
    r(g, 6, 13, 4, 2, PAL.gold);
    // arms
    for (const x of [0, 21]) {
      r(g, x, 10, 3, 9, PAL.outline);
      r(g, x + (x === 0 ? 1 : 0), 11, 2, 6, 0x8b2020);
      r(g, x, 17, 3, 3, PAL.outline);
      r(g, x + 1, 17, 1, 2, 0xd9a87a);
    }
    // head + bandana
    r(g, 6, 3, 12, 8, PAL.outline);
    r(g, 7, 4, 10, 6, 0xd9a87a);
    r(g, 7, 7, 10, 3, PAL.red);
    r(g, 9, 5, 2, 2, PAL.outline);
    r(g, 13, 5, 2, 2, PAL.outline);
    r(g, 9, 5, 1, 1, 0xffe08a);
    r(g, 13, 5, 1, 1, 0xffe08a);
    // hat with gold band and horns
    r(g, 3, 2, 18, 3, PAL.outline);
    r(g, 4, 3, 16, 1, 0x3a2a22);
    r(g, 7, -0, 10, 3, PAL.outline);
    r(g, 8, 0, 8, 2, 0x3a2a22);
    r(g, 8, 2, 8, 1, PAL.gold);
    r(g, 4, 0, 2, 3, PAL.gold);
    r(g, 18, 0, 2, 3, PAL.gold);
  });
}

/** Forest ground tiles (40px): meadow grass with tufts, and a dry-grass variant. */
export function makeForestGroundTextures(scene: Phaser.Scene, tile = 40): void {
  const n = Math.round(tile / U);
  const make = (key: string, base: number, hi: number, lo: number, seed: number, flowers: boolean) =>
    bake(scene, key, tile, tile, (g) => {
      const rand = rng(seed);
      r(g, 0, 0, n, n, base);
      for (let k = 0; k < 12; k++) r(g, Math.floor(rand() * (n - 1)), Math.floor(rand() * (n - 1)), 1, 1, hi);
      for (let k = 0; k < 8; k++) {
        const x = 1 + Math.floor(rand() * (n - 4));
        const y = 2 + Math.floor(rand() * (n - 5));
        r(g, x, y, 1, 3, lo);
        r(g, x + 1, y + 1, 1, 2, lo);
        r(g, x + 2, y, 1, 3, lo);
      }
      if (flowers) {
        for (const c of [0xf2d27a, 0xe36a8c, 0xffffff]) {
          r(g, 1 + Math.floor(rand() * (n - 2)), 1 + Math.floor(rand() * (n - 2)), 1, 1, c);
        }
      }
    });
  make("jrpg-forest-a", 0x8f9a52, 0xa6b062, 0x6f7a3a, 51, true);
  make("jrpg-forest-b", 0xc9b872, 0xd9c98a, 0x9a8a4a, 63, false);
}

/** Foothill ridge on the north edge: grey rock with pinyon/juniper clumps. */
export function makeRidgeTexture(scene: Phaser.Scene, tile: number): string {
  const key = `jrpg-ridge-${tile}`;
  if (scene.textures.exists(key)) return key;
  const n = Math.round(tile / U);
  return bake(scene, key, tile, tile, (g) => {
    const rand = rng(91);
    r(g, 0, 0, n, n, 0x9a8a6a);
    r(g, 0, 0, n, Math.floor(n * 0.6), PAL.stoneLo);
    for (let k = 0; k < 18; k++) r(g, Math.floor(rand() * (n - 2)), Math.floor(rand() * (n - 2)), 2, 1, PAL.stone);
    for (let k = 0; k < 4; k++) r(g, Math.floor(rand() * (n - 4)), Math.floor(rand() * (n / 2)), 3, 1, PAL.outline);
    // pine clumps along the lower half
    for (const x of [2, n - 8]) {
      r(g, x, n - 10, 6, 6, PAL.outline);
      r(g, x + 1, n - 9, 4, 4, 0x2f4a2a);
      r(g, x + 2, n - 8, 1, 2, 0x3f6035);
      r(g, x + 2, n - 4, 2, 4, PAL.wood);
    }
  });
}

/** Caravan pad ground: plank platform with wheel ruts, sized to the footprint. */
export function makeCaravanPadTexture(scene: Phaser.Scene, wPx: number, hPx: number): string {
  const gw = Math.ceil(wPx / U);
  const gh = Math.ceil(hPx / U);
  return bake(scene, `jrpg-pad-${gw}x${gh}`, gw * U, gh * U, (g) => {
    r(g, 0, 0, gw, gh, PAL.outline);
    r(g, 1, 1, gw - 2, gh - 2, 0x8a7a5e);
    for (let y = 2; y < gh - 2; y += 4) {
      r(g, 1, y, gw - 2, 1, 0x6e5f46);
      r(g, 1, y + 1, gw - 2, 1, 0x9a8a6c);
    }
    // wheel ruts
    r(g, 4, 3, 2, gh - 6, 0x5a4a34);
    r(g, gw - 6, 3, 2, gh - 6, 0x5a4a34);
    // corner nails
    for (const [x, y] of [[2, 2], [gw - 3, 2], [2, gh - 3], [gw - 3, gh - 3]] as const) {
      r(g, x, y, 1, 1, PAL.stoneHi);
    }
  });
}

/** Creek strip along the east fence: water with ripples and sandy banks. */
export function makeCreekTexture(
  scene: Phaser.Scene,
  wPx: number,
  hPx: number,
  drained = false,
): string {
  const gw = Math.ceil(wPx / U);
  const gh = Math.ceil(hPx / U);
  const name = `jrpg-creek-${drained ? "dry-" : ""}${gw}x${gh}`;
  return bake(scene, name, gw * U, gh * U, (g) => {
    const rand = rng(77);
    r(g, 0, 0, gw, gh, PAL.outline);
    if (drained) {
      // Drought: cracked dry bed instead of water
      r(g, 1, 1, gw - 2, gh - 2, 0x8a7050);
      r(g, 1, 1, 2, gh - 2, 0x6e5a40);
      for (let k = 0; k < 14; k++) {
        const x = 3 + Math.floor(rand() * (gw - 9));
        const y = 2 + Math.floor(rand() * (gh - 4));
        r(g, x, y, 4, 1, 0x5a4632);
        r(g, x + 1, y + 1, 1, 2, 0x5a4632);
      }
      r(g, 1, 6, 2, 2, PAL.stone);
      r(g, 1, gh - 9, 3, 2, PAL.stoneLo);
      return;
    }
    // Sandy banks, then a channel that winds left and right down the strip.
    r(g, 1, 1, gw - 2, gh - 2, 0xc8b07a);
    // Wider bends: the channel swings about 4 art px either side of centre.
    const mid = (y: number) => Math.floor((gw - 2) / 2 + Math.sin(y * 0.32) * 4);
    const half = (y: number) => 3 + (Math.sin(y * 0.9 + 1.3) > 0.35 ? 1 : 0);
    for (let y = 1; y < gh - 1; y++) {
      const c = mid(y);
      const h = half(y);
      r(g, c - h, y, 2 * h + 1, 1, PAL.water);
      r(g, c - h, y, 1, 1, 0x2d6288); // shaded bank edge
      r(g, c + h, y, 1, 1, 0x5a9ac4);
      r(g, c - h - 1, y, 1, 1, 0x9a8a5e); // wet sand
    }
    // current ripples inside the channel
    for (let k = 0; k < 12; k++) {
      const y = 2 + Math.floor(rand() * (gh - 4));
      const h = half(y);
      const x = mid(y) - h + 1 + Math.floor(rand() * Math.max(1, 2 * h - 3));
      r(g, x, y, 3, 1, PAL.waterHi);
    }
    // reeds on both banks, following the bend
    for (let y = 3; y < gh - 3; y += 4) {
      const lx = mid(y) - half(y) - 2;
      const rx = mid(y) + half(y) + 2;
      if (lx >= 1) {
        r(g, lx, y - 2, 1, 4, 0x5f7a34);
        r(g, lx, y - 3, 1, 1, 0xa6b062);
      }
      if (rx <= gw - 2) {
        r(g, rx, y - 1, 1, 4, 0x5f7a34);
        r(g, rx, y - 2, 1, 1, 0xa6b062);
      }
    }
    // rocky banks and riparian tufts (willow, cottonwood) in dry country
    r(g, 1, 6, 2, 2, PAL.stone);
    r(g, 1, gh - 9, 3, 2, PAL.stoneLo);
    for (let y = 5; y < gh - 4; y += 9) {
      const rx = mid(y) + half(y) + 3;
      if (rx <= gw - 3) {
        r(g, rx, y, 2, 2, PAL.stone);
        r(g, rx + 1, y - 1, 2, 2, 0x7d9a4a);
        r(g, rx, y - 2, 3, 2, 0x6a8a3e);
      }
    }
    // small plank dock jutting out from the east bank
    const yd = Math.floor(gh * 0.55);
    if (yd + 2 < gh - 1) {
      const c = mid(yd);
      const h = half(yd);
      const x0 = c + h - 3;
      r(g, x0, yd, 5, 2, PAL.outline);
      r(g, x0, yd, 5, 1, PAL.wood);
      r(g, x0, yd + 1, 5, 1, PAL.woodLo);
      r(g, x0 + 1, yd, 1, 2, PAL.woodLo);
      r(g, x0 + 3, yd, 1, 2, PAL.woodLo);
    }
  });
}

/** Build-menu pictures of the real Town buildings so a building looks the same everywhere. */
export function makeBuildingMenuIcons(
  scene: Phaser.Scene,
  entries: { id: BuildingId; w: number; h: number; wall: number; roof: number }[],
): void {
  for (const e of entries) {
    const key = `pic-${e.id}`;
    if (scene.textures.exists(key)) continue;
    const tex = makeBuildingTextures(scene, e.id, e.w * 52 - 8, e.h * 52 - 8, e.wall, e.roof);
    const canvas = scene.textures.createCanvas(key, 64, 64);
    if (!canvas) continue;
    const ctx = canvas.getContext();
    ctx.imageSmoothingEnabled = false;
    const k = Math.min(58 / tex.widthPx, 54 / tex.heightPx);
    const dw = Math.round(tex.widthPx * k);
    const dh = Math.round(tex.heightPx * k);
    const dx = Math.round((64 - dw) / 2);
    const dy = 60 - dh;
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(dx + 2, 58, dw - 4, 4);
    for (const kk of [tex.wallKey, tex.roofKey]) {
      ctx.drawImage(scene.textures.get(kk).getSourceImage() as CanvasImageSource, dx, dy, dw, dh);
    }
    canvas.refresh();
  }
}

// ───────────────────────── Caravan ─────────────────────────

/** Covered wagon (top-down 3/4, 52×44) and draft horse (30×26). */
function drawWagon(g: G): void {
    // shadow
    r(g, 3, 20, 20, 2, 0x000000, 0.22);
    // back wheels
    for (const x of [2, 20]) {
      r(g, x, 11, 4, 9, PAL.outline);
      r(g, x + 1, 12, 2, 7, PAL.woodLo);
      r(g, x + 1, 15, 2, 1, PAL.stoneHi);
    }
    // wooden bed
    r(g, 3, 11, 20, 8, PAL.outline);
    r(g, 4, 12, 18, 6, PAL.wood);
    r(g, 4, 12, 18, 1, PAL.woodHi);
    r(g, 4, 16, 18, 1, PAL.woodLo);
    // canvas bonnet with ribs
    r(g, 3, 1, 20, 12, PAL.outline);
    r(g, 4, 2, 18, 10, 0xe6d8b4);
    r(g, 5, 2, 16, 2, 0xf5ecd0);
    for (const x of [8, 13, 18]) r(g, x, 2, 1, 10, 0xb8a47c);
    r(g, 4, 10, 18, 2, 0xcbb98f);
    // front wheels
    for (const x of [2, 20]) {
      r(g, x, 14, 4, 7, PAL.outline);
      r(g, x + 1, 15, 2, 5, PAL.woodLo);
      r(g, x + 1, 17, 2, 1, PAL.stoneHi);
    }
    // tongue / hitch toward the horse
    r(g, 23, 15, 3, 2, PAL.outline);
    r(g, 23, 15, 3, 1, PAL.woodHi);
}

export function makeCaravanTextures(scene: Phaser.Scene): void {
  bake(scene, "jrpg-wagon", 52, 44, drawWagon);
  // Wagon with the driver seated at the front, steering (single sprite).
  bake(scene, "jrpg-wagon-driver", 52, 44, (g) => {
    drawWagon(g);
    // seat board on the front edge
    r(g, 18, 12, 7, 2, PAL.outline);
    r(g, 19, 12, 5, 1, PAL.woodHi);
    // driver: hat, face, coat, arms out to the reins
    r(g, 19, 4, 5, 2, PAL.outline); // hat brim
    r(g, 20, 2, 3, 3, PAL.outline);
    r(g, 21, 3, 1, 1, 0x8a7050);
    r(g, 20, 5, 3, 3, 0xd9a87a); // face
    r(g, 20, 5, 1, 1, PAL.outline);
    r(g, 19, 8, 5, 4, PAL.outline); // body
    r(g, 20, 8, 3, 3, 0x6a7a8a);
    r(g, 24, 9, 3, 1, PAL.outline); // arm + reins toward horse
    r(g, 24, 10, 6, 1, 0xd9c9a3);
  });
  bake(scene, "jrpg-horse", 30, 26, (g) => {
    r(g, 1, 11, 13, 2, 0x000000, 0.22);
    // tail
    r(g, 0, 3, 2, 5, PAL.outline);
    r(g, 0, 4, 1, 3, 0x3a2a22);
    // body
    r(g, 1, 3, 9, 6, PAL.outline);
    r(g, 2, 4, 7, 4, 0x8a5a38);
    r(g, 2, 4, 7, 1, 0xa87048);
    // legs
    for (const x of [2, 4, 7, 9]) r(g, x, 8, 1, 4, PAL.outline);
    // neck + head
    r(g, 9, 1, 3, 5, PAL.outline);
    r(g, 10, 2, 1, 3, 0x8a5a38);
    r(g, 11, 2, 4, 4, PAL.outline);
    r(g, 12, 3, 2, 2, 0x9a6a42);
    r(g, 13, 4, 1, 1, PAL.outline);
    r(g, 10, 0, 2, 3, 0x3a2a22); // mane
  });
}

/**
 * Two-frame walk for creatures (`<base>` and `<base>~1`): legs alternate while
 * moving and the sprite mirrors to face its travel direction (art faces right).
 */
export function attachStepAnim(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite,
  base: string,
  facesRight = true,
): void {
  if (!scene.textures.exists(`${base}~1`)) return;
  let lx = sprite.x;
  let ly = sprite.y;
  let t = 0;
  const onUpdate = (_time: number, delta: number) => {
    if (!sprite.active) return;
    const dx = sprite.x - lx;
    const dy = sprite.y - ly;
    lx = sprite.x;
    ly = sprite.y;
    const speed = (Math.hypot(dx, dy) / Math.max(1, delta)) * 1000;
    const moving = speed > 8 && speed < 500;
    if (moving) {
      t += delta;
      if (Math.abs(dx) > 0.2) sprite.setFlipX(facesRight ? dx < 0 : dx > 0);
    } else t = 0;
    const key = moving && Math.floor(t / 140) % 2 === 1 ? `${base}~1` : base;
    if (sprite.texture.key !== key) sprite.setTexture(key);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  sprite.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
  });
}

// ───────────────────────── Autotiled roads ─────────────────────────

export const ROAD_N = 1;
export const ROAD_E = 2;
export const ROAD_S = 4;
export const ROAD_W = 8;

/**
 * Dirt-road autotile for a neighbour mask (N=1, E=2, S=4, W=8): a rounded
 * junction plus an arm to each connected side. Arms always cross the tile edge
 * at the same pixels, so neighbouring tiles join without seams; the sides get
 * a little hand-made wobble in between. Transparent outside the road so the
 * ground shows through and the edges fade into sand.
 */
export function makeRoadAutotiles(scene: Phaser.Scene, tile: number): void {
  const n = Math.round(tile / U);
  const lo = Math.floor((n - 12) / 2); // road spans [lo, lo+12)
  const hi = lo + 12;
  for (let mask = 0; mask < 16; mask++) {
    bake(scene, `jrpg-roadm-${mask}`, tile, tile, (g) => {
      const rand = rng(900 + mask);
      const inShape: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
      const set = (x: number, y: number) => {
        if (x >= 0 && y >= 0 && x < n && y < n) inShape[y]![x] = true;
      };
      // junction (bigger when the road is isolated or a dead end so it reads as a patch)
      for (let y = lo; y < hi; y++) for (let x = lo; x < hi; x++) set(x, y);
      // round corners that no arm leaves through
      const clip = (cx: number, cy: number, dx: number, dy: number, open: boolean) => {
        if (open) return;
        inShape[cy]![cx] = false;
        inShape[cy]![cx + dx] = false;
        inShape[cy + dy]![cx] = false;
      };
      clip(lo, lo, 1, 1, !!(mask & ROAD_N) || !!(mask & ROAD_W));
      clip(hi - 1, lo, -1, 1, !!(mask & ROAD_N) || !!(mask & ROAD_E));
      clip(lo, hi - 1, 1, -1, !!(mask & ROAD_S) || !!(mask & ROAD_W));
      clip(hi - 1, hi - 1, -1, -1, !!(mask & ROAD_S) || !!(mask & ROAD_E));
      // arms with wobbly sides (exact width at the tile edge)
      const wob = (len: number) => {
        const out: number[] = [];
        for (let i = 0; i < len; i++) out.push(i < 2 ? 0 : Math.floor(rand() * 3) - 1);
        return out;
      };
      const arm = (dirMask: number, horizontal: boolean, start: number, end: number, step: number) => {
        if (!(mask & dirMask)) return;
        const w1 = wob(Math.abs(end - start));
        let i = 0;
        for (let p = start; p !== end; p += step, i++) {
          const wv = w1[Math.abs(end - start) - 1 - i] ?? 0; // 0 at the tile edge
          const a = lo + (wv > 0 ? 0 : wv);
          const b = hi + (wv < 0 ? 0 : wv) - (wv > 0 ? 1 : 0);
          for (let q = a; q < b; q++) {
            if (horizontal) set(p, q);
            else set(q, p);
          }
        }
      };
      arm(ROAD_N, false, lo, -1, -1);
      arm(ROAD_S, false, hi, n, 1);
      arm(ROAD_W, true, lo, -1, -1);
      arm(ROAD_E, true, hi, n, 1);

      const solid = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < n && y < n ? inShape[y]![x]! : false;
      // fringe (soft darker sand just outside the road), then dirt, then rim
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          if (inShape[y]![x]) continue;
          if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
            if (x >= 0 && y >= 0 && x < n && y < n) r(g, x, y, 1, 1, PAL.dustLo, 0.55);
          }
        }
      }
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          if (!inShape[y]![x]) continue;
          const edge =
            (x > 0 && !inShape[y]![x - 1]) ||
            (x < n - 1 && !inShape[y]![x + 1]) ||
            (y > 0 && !inShape[y - 1]![x]) ||
            (y < n - 1 && !inShape[y + 1]![x]);
          const v = rand();
          const c = edge
            ? PAL.dirtLo
            : v < 0.12
              ? 0xc49a60
              : v < 0.2
                ? PAL.dirtLo
                : PAL.dirt;
          r(g, x, y, 1, 1, c);
        }
      }
      // wheel ruts along the arms (dotted, darker)
      const rut = (x: number, y: number) => {
        if (inShape[y]?.[x] && rand() < 0.75) r(g, x, y, 1, 1, PAL.dirtLo);
      };
      for (let t = 0; t < n; t++) {
        if (mask & (ROAD_E | ROAD_W)) {
          rut(t, lo + 3);
          rut(t, hi - 4);
        }
        if (mask & (ROAD_N | ROAD_S)) {
          rut(lo + 3, t);
          rut(hi - 4, t);
        }
      }
    });
  }
}

/**
 * Western building-site art for all buildings, sized to the footprint.
 * Stage 0 stone footing + corner posts + rope, 1 timber frame with some
 * boards, 2 boarded walls, rafters, half-shingled roof, tarp and ladder.
 * Texture is footprint wide and 10 art-px taller (headroom for roofs/posts).
 */
export function makeConstructionTexture(
  scene: Phaser.Scene,
  stage: number,
  wPx: number,
  bodyHPx: number,
): { key: string; heightPx: number } {
  const st = Math.max(0, Math.min(2, stage));
  const heightPx = bodyHPx + 20;
  const key = `jrpg-site-${st}-${Math.round(wPx)}x${Math.round(bodyHPx)}`;
  bake(scene, key, Math.round(wPx), heightPx, (g) => {
    const W = Math.floor(wPx / U);
    const H = Math.floor(heightPx / U);
    const top = 10; // body starts below headroom
    const bh = H - top;
    const rand = rng(W * 31 + bh * 7 + st);
    // sawdust / dirt apron
    r(g, 0, top + 2, W, bh - 2, PAL.dirt, 0.55);
    for (let i = 0; i < W * 2; i++) {
      r(g, Math.floor(rand() * W), top + 2 + Math.floor(rand() * (bh - 2)), 1, 1, PAL.dirtLo, 0.7);
    }
    const ix = 3;
    const bx = ix, bw = W - ix * 2;
    const by = top + 4, bbh = bh - 6;
    // stone footing ring
    r(g, bx, by + bbh - 3, bw, 3, PAL.stone, 1);
    r(g, bx, by + bbh - 1, bw, 1, PAL.outline, 0.6);
    for (let x = bx + 3; x < bx + bw; x += 5) r(g, x, by + bbh - 3, 1, 2, PAL.outline, 0.35);
    if (st === 0) {
      // open footing with dirt inside + plank stack + sawhorse
      r(g, bx, by + 2, 2, bbh - 4, PAL.stone, 1);
      r(g, bx + bw - 2, by + 2, 2, bbh - 4, PAL.stone, 1);
      r(g, bx, by + 2, bw, 2, PAL.stone, 1);
      r(g, bx + 2, by + 4, bw - 4, bbh - 8, PAL.dirtLo, 0.9);
      for (const px of [bx, bx + bw - 2]) {
        r(g, px, top - 4, 2, bbh + 2, PAL.woodLo, 1);
        r(g, px, top - 4, 1, bbh + 2, PAL.woodHi, 1);
      }
      r(g, bx, top - 3, bw, 1, 0xd9c9a3, 1); // rope
      r(g, bx, top + 5, bw, 1, 0xd9c9a3, 0.8);
      const sx = bx + 4, sy = by + bbh - 8;
      r(g, sx, sy, 8, 2, PAL.woodHi, 1);
      r(g, sx, sy + 2, 8, 1, PAL.woodLo, 1);
      r(g, sx + 1, sy - 2, 6, 2, PAL.wood, 1);
    } else {
      // timber frame
      r(g, bx, by, bw, 2, PAL.woodLo, 1); // top plate
      r(g, bx, by + bbh - 5, bw, 2, PAL.woodLo, 1); // sill
      const studStep = Math.max(5, Math.floor(bw / Math.max(2, Math.round(bw / 7))));
      for (let x = bx; x <= bx + bw - 2; x += studStep) {
        r(g, x, by, 2, bbh - 3, PAL.wood, 1);
        r(g, x, by, 1, bbh - 3, PAL.woodHi, 1);
      }
      r(g, bx + bw - 2, by, 2, bbh - 3, PAL.wood, 1);
      // diagonal brace
      for (let i = 0; i < Math.min(bw, bbh) - 6; i++) {
        r(g, bx + 2 + i, by + 2 + Math.floor((i * (bbh - 8)) / Math.max(1, bw - 6)), 1, 1, PAL.woodLo, 1);
      }
    }
    if (st >= 1) {
      // board walls: stage 1 left third, stage 2 whole wall
      const boarded = st === 1 ? Math.floor(bw / 3) : bw;
      for (let y = by + 2; y < by + bbh - 5; y += 3) {
        r(g, bx, y, boarded, 2, y % 6 === 0 ? PAL.wood : PAL.woodHi, 1);
        r(g, bx, y + 2, boarded, 1, PAL.woodLo, 1);
      }
      if (st === 1) {
        // plank pile on the right
        const sx = bx + bw - 10, sy = by + bbh - 9;
        r(g, sx, sy, 9, 2, PAL.woodHi, 1);
        r(g, sx, sy + 2, 9, 1, PAL.woodLo, 1);
        r(g, sx + 1, sy - 2, 7, 2, PAL.wood, 1);
      }
    }
    if (st === 2) {
      // rafters + half shingled roof + tarp
      const roofY = top - 6;
      r(g, bx - 1, roofY + 6, bw + 2, 3, PAL.woodLo, 1);
      for (let x = bx; x < bx + bw; x += 4) {
        r(g, x, roofY + 2, 1, 6, PAL.wood, 1);
      }
      r(g, bx, roofY + 1, bw, 1, PAL.woodHi, 1); // ridge pole
      const half = Math.floor(bw / 2);
      for (let y = roofY + 3; y < roofY + 9; y += 2) {
        r(g, bx + half, y, bw - half, 2, 0x7d5a3a, 1);
        r(g, bx + half, y + 1, bw - half, 1, PAL.woodLo, 1);
      }
      r(g, bx + 1, roofY + 3, Math.floor(half * 0.6), 5, 0xe6dcc0, 0.9); // tarp
      r(g, bx + 1, roofY + 7, Math.floor(half * 0.6), 1, 0xb9ac8a, 1);
      // ladder
      const lx = bx + bw + 0, ly = top + 2;
      r(g, lx - 1, ly, 1, bbh, PAL.woodLo, 1);
      r(g, lx + 1, ly, 1, bbh, PAL.woodLo, 1);
      for (let y = ly + 2; y < ly + bbh - 2; y += 3) r(g, lx - 1, y, 3, 1, PAL.woodHi, 1);
    }
    // outline
    g.lineStyle(U, PAL.outline, 0.55);
    g.strokeRect(bx * U, by * U, bw * U, bbh * U);
  });
  return { key, heightPx };
}
