/**
 * Interior art kit: plank floors, wall blocks and one 1-tile prop sprite per
 * prop label (see docs/design/art-style.md). Same rules as the town: 1 art
 * pixel = U screen px, dark outline, light from top-left, no image files.
 * A room tile is 40 px = 20 art pixels.
 */

import Phaser from "phaser";
import { PAL, bake, box, r, shade, U, type G } from "./jrpgArt";

const T = 20; // art pixels per room tile

const hex = (c: number) => c.toString(16).padStart(6, "0");

/** Plank floor tile in the room's colour; `alt` alternates the plank offset. */
export function interiorFloorKey(
  scene: Phaser.Scene,
  color: number,
  alt: boolean,
): string {
  const key = `int-floor-${hex(color)}-${alt ? "b" : "a"}`;
  return bake(scene, key, T * U, T * U, (g) => {
    const base = alt ? shade(color, 0.93) : color;
    r(g, 0, 0, T, T, base);
    // plank seams
    for (const y of [0, 5, 10, 15]) r(g, 0, y, T, 1, shade(base, 0.72));
    // staggered butt joints
    const off = alt ? 6 : 13;
    for (let i = 0; i < 4; i++) {
      r(g, (off + i * 7) % T, i * 5 + 1, 1, 4, shade(base, 0.78));
    }
    // top-left light on each plank
    for (const y of [1, 6, 11, 16]) r(g, 0, y, T, 1, shade(base, 1.12));
    // grain flecks
    r(g, 4, 3, 2, 1, shade(base, 0.88));
    r(g, 12, 8, 3, 1, shade(base, 0.88));
    r(g, 7, 13, 2, 1, shade(base, 0.88));
    r(g, 15, 18, 2, 1, shade(base, 0.88));
  });
}

/** Wall block: dark planks with a lighter cap. */
export function interiorWallKey(scene: Phaser.Scene): string {
  return bake(scene, "int-wall", T * U, T * U, (g) => {
    r(g, 0, 0, T, T, PAL.outline);
    r(g, 0, 0, T, 18, PAL.woodLo);
    for (let x = 0; x < T; x += 5) r(g, x, 0, 1, 18, shade(PAL.woodLo, 0.7));
    r(g, 0, 0, T, 2, PAL.wood); // cap highlight
    r(g, 0, 17, T, 1, shade(PAL.woodLo, 0.6));
    r(g, 0, 18, T, 2, shade(PAL.outline, 1.4)); // skirting shadow
  });
}

/** Door mat / doorway marker used for both interior doors. */
export function interiorDoorKey(scene: Phaser.Scene): string {
  return bake(scene, "int-door", T * U, T * U, (g) => {
    r(g, 0, 0, T, T, PAL.outline);
    r(g, 1, 0, 18, 18, PAL.woodLo);
    r(g, 3, 1, 14, 17, PAL.wood);
    r(g, 3, 1, 14, 2, PAL.woodHi);
    r(g, 9, 1, 2, 17, PAL.outline); // seam
    r(g, 12, 9, 2, 2, PAL.gold); // handle
    r(g, 2, 18, 16, 2, PAL.dirtLo); // threshold
  });
}

type Draw = (g: G) => void;

const wood: number = PAL.wood;
const woodHi: number = PAL.woodHi;
const woodLo: number = PAL.woodLo;

const bedDraw = (blanket: number): Draw => (g) => {
  box(g, 2, 1, 16, 18, woodLo); // frame
  box(g, 3, 2, 14, 5, PAL.cream); // pillow
  r(g, 4, 3, 12, 1, 0xffffff, 0.5);
  box(g, 3, 7, 14, 11, blanket); // blanket
  r(g, 4, 8, 12, 1, shade(blanket, 1.25));
  r(g, 3, 12, 14, 1, shade(blanket, 0.8));
  r(g, 4, 16, 12, 1, shade(blanket, 0.8));
};

const crate = (g: G, x = 3, y = 4, w = 14, h = 13): void => {
  box(g, x, y, w, h, wood);
  r(g, x + 1, y + 1, w - 2, 1, woodHi);
  r(g, x + 1, y + h / 2, w - 2, 1, woodLo);
  r(g, x + 1, y + 1, 1, h - 2, woodLo);
  r(g, x + w - 2, y + 1, 1, h - 2, woodLo);
};

const table = (g: G, top: number = wood): void => {
  box(g, 1, 3, 18, 13, top);
  r(g, 2, 4, 16, 1, woodHi);
  r(g, 2, 14, 16, 1, woodLo);
  r(g, 2, 16, 2, 3, PAL.outline);
  r(g, 16, 16, 2, 3, PAL.outline);
};

/** label → sprite. Anything missing falls back to a crate. */
const PROPS: Record<string, Draw> = {
  Desk: (g) => {
    table(g, 0x7a4e2a);
    box(g, 5, 5, 6, 5, PAL.cream); // paper
    r(g, 6, 6, 4, 1, PAL.outline);
    r(g, 6, 8, 3, 1, PAL.outline);
    r(g, 13, 6, 2, 4, PAL.red); // ink pot
  },
  Crates: (g) => {
    crate(g, 1, 8, 10, 10);
    crate(g, 9, 5, 10, 13);
  },
  Pot: (g) => {
    box(g, 4, 9, 12, 9, 0x4a5560);
    r(g, 5, 10, 10, 1, 0x7a8a96);
    box(g, 14, 11, 4, 3, 0x4a5560);
    r(g, 7, 5, 6, 4, 0x2a1a12);
    r(g, 8, 3, 1, 2, PAL.cream, 0.7);
  },
  Footlocker: (g) => {
    crate(g, 2, 6, 16, 12);
    r(g, 9, 11, 2, 3, PAL.gold);
  },
  Bar: (g) => {
    box(g, 0, 4, 20, 14, 0x5a3220);
    r(g, 0, 4, 20, 3, 0x8a5a3a); // polished top
    r(g, 1, 4, 18, 1, 0xb8825a);
    box(g, 4, 1, 3, 4, 0x6aa8a0); // bottle
    box(g, 10, 2, 3, 3, 0xb8483a); // bottle
    r(g, 3, 11, 14, 1, 0x3d2418);
  },
  Stools: (g) => {
    for (const x of [1, 11]) {
      box(g, x + 1, 5, 7, 4, 0x8a5a3a);
      r(g, x + 3, 9, 3, 7, PAL.outline);
      r(g, x + 1, 16, 7, 1, PAL.outline);
    }
  },
  Piano: (g) => {
    box(g, 0, 3, 20, 15, 0x2a1a12);
    r(g, 1, 4, 18, 1, 0x5a3a28);
    r(g, 2, 11, 16, 4, PAL.cream);
    for (let x = 3; x < 17; x += 2) r(g, x, 11, 1, 4, PAL.outline);
    r(g, 4, 7, 12, 2, 0x4a3426);
  },
  Keg: (g) => {
    box(g, 3, 3, 14, 15, wood);
    r(g, 3, 6, 14, 1, PAL.stoneLo);
    r(g, 3, 13, 14, 1, PAL.stoneLo);
    r(g, 4, 4, 2, 13, woodHi);
    r(g, 9, 9, 3, 3, PAL.outline);
  },
  Anvil: (g) => {
    box(g, 2, 5, 16, 5, PAL.stoneLo);
    r(g, 3, 6, 14, 1, PAL.stoneHi);
    box(g, 6, 10, 8, 4, PAL.stoneLo);
    box(g, 4, 14, 12, 4, 0x6e4727);
  },
  Forge: (g) => {
    box(g, 1, 2, 18, 16, PAL.stone);
    r(g, 2, 3, 16, 2, PAL.stoneHi);
    box(g, 4, 8, 12, 8, 0x2a1a12);
    r(g, 6, 11, 8, 4, 0xe0702a);
    r(g, 8, 10, 4, 3, 0xf2d27a);
    r(g, 9, 0, 3, 3, PAL.stoneLo); // chimney foot
  },
  Bellows: (g) => {
    box(g, 3, 4, 14, 8, 0x8a5a3a);
    r(g, 4, 5, 12, 1, woodHi);
    r(g, 4, 8, 12, 1, woodLo);
    box(g, 6, 12, 8, 3, PAL.stoneLo);
    r(g, 15, 13, 4, 2, PAL.outline);
  },
  "Tool chest": (g) => {
    crate(g, 2, 6, 16, 12);
    r(g, 3, 8, 14, 1, PAL.stoneLo);
    r(g, 4, 3, 2, 3, PAL.stoneHi);
    r(g, 9, 2, 2, 4, PAL.red);
    r(g, 14, 3, 2, 3, PAL.stoneHi);
  },
  Counter: (g) => {
    box(g, 0, 5, 20, 13, 0x6b4a28);
    r(g, 0, 5, 20, 3, woodHi);
    r(g, 2, 11, 16, 1, woodLo);
    box(g, 14, 2, 4, 4, PAL.cream);
  },
  Scale: (g) => {
    r(g, 9, 3, 2, 12, PAL.stoneLo);
    r(g, 3, 4, 14, 1, PAL.stone);
    box(g, 2, 6, 5, 3, PAL.stoneHi);
    box(g, 13, 6, 5, 3, PAL.stoneHi);
    box(g, 6, 15, 8, 3, PAL.stoneLo);
  },
  Hides: (g) => {
    box(g, 2, 6, 16, 12, 0xa8845a);
    r(g, 3, 7, 14, 2, 0xc8a478);
    r(g, 3, 11, 14, 1, 0x8a6a44);
    r(g, 3, 14, 14, 1, 0x8a6a44);
  },
  Shelves: (g) => {
    box(g, 0, 2, 20, 16, 0x4a3820);
    for (const y of [6, 11, 16]) r(g, 1, y, 18, 1, woodHi);
    crate(g, 2, 2, 5, 4);
    box(g, 9, 3, 4, 3, PAL.stone);
    box(g, 4, 7, 6, 4, 0x6a8a58);
    box(g, 12, 8, 5, 3, PAL.red);
    crate(g, 2, 12, 7, 4);
    box(g, 12, 12, 6, 4, 0xa8845a);
  },
  Barrel: (g) => {
    box(g, 3, 2, 14, 17, wood);
    r(g, 3, 6, 14, 1, PAL.stoneLo);
    r(g, 3, 14, 14, 1, PAL.stoneLo);
    r(g, 4, 3, 2, 15, woodHi);
  },
  Stove: (g) => {
    box(g, 3, 3, 14, 15, 0x3a3a40);
    r(g, 4, 4, 12, 1, 0x6a6a72);
    box(g, 6, 10, 8, 5, 0x1a1a1e);
    r(g, 8, 12, 4, 2, 0xe0702a);
    r(g, 15, 0, 3, 4, 0x2a2a30);
  },
  Table: (g) => {
    table(g);
    r(g, 7, 6, 5, 4, PAL.cream);
    r(g, 13, 5, 3, 4, 0x6aa8a0);
  },
  Trunk: (g) => {
    crate(g, 1, 6, 18, 12);
    r(g, 1, 9, 18, 1, PAL.stoneLo);
    r(g, 9, 11, 2, 3, PAL.gold);
  },
  Stool: (g) => {
    box(g, 4, 6, 12, 5, 0x8a5a3a);
    r(g, 6, 11, 3, 7, PAL.outline);
    r(g, 12, 11, 3, 7, PAL.outline);
  },
  Crate: (g) => crate(g),
  Boots: (g) => {
    box(g, 3, 8, 6, 10, 0x5a3820);
    box(g, 11, 8, 6, 10, 0x5a3820);
    r(g, 3, 16, 8, 2, PAL.outline);
    r(g, 11, 16, 8, 2, PAL.outline);
  },
  "Bottle shelf": (g) => {
    box(g, 0, 2, 20, 16, 0x4a3820);
    for (const y of [8, 14]) r(g, 1, y, 18, 1, woodHi);
    for (const [x, c] of [[2, 0x6aa8a0], [6, PAL.red], [10, 0xd8b04a], [14, 0x6aa8a0]] as const) {
      box(g, x, 4, 3, 4, c);
      box(g, x + 1, 10, 3, 4, c === PAL.red ? 0x6aa8a0 : PAL.red);
    }
    r(g, 3, 16, 14, 1, PAL.outline);
  },
  "Table set": (g) => {
    box(g, 4, 6, 12, 8, wood);
    r(g, 5, 7, 10, 1, woodHi);
    r(g, 6, 14, 2, 4, PAL.outline);
    r(g, 12, 14, 2, 4, PAL.outline);
    box(g, 0, 8, 3, 5, 0x8a5a3a); // chairs
    box(g, 17, 8, 3, 5, 0x8a5a3a);
    box(g, 8, 4, 4, 3, PAL.cream); // plate
    r(g, 9, 5, 2, 1, PAL.red);
  },
  Stage: (g) => {
    r(g, 0, 2, 20, 18, 0x7a4e2a);
    r(g, 0, 2, 20, 2, woodHi);
    r(g, 0, 18, 20, 2, woodLo);
    for (const x of [4, 9, 14]) r(g, x, 4, 1, 14, woodLo);
  },
  Rug: (g) => {
    box(g, 1, 3, 18, 14, 0x8a3a2a);
    r(g, 3, 5, 14, 10, 0xc89a4a);
    r(g, 5, 7, 10, 6, 0x8a3a2a);
    r(g, 9, 9, 2, 2, 0xc89a4a);
  },
  Window: (g) => {
    box(g, 3, 2, 14, 12, woodLo);
    r(g, 4, 3, 12, 10, 0x8fc4e0);
    r(g, 4, 3, 12, 3, 0xbfe0f0);
    r(g, 9, 3, 2, 10, woodLo);
    r(g, 4, 8, 12, 1, woodLo);
    r(g, 2, 14, 16, 2, woodHi);
  },
  Blueprints: (g) => {
    box(g, 2, 2, 16, 12, 0xcfc6a0);
    r(g, 4, 4, 12, 1, 0x3a7ca8);
    r(g, 4, 7, 8, 1, 0x3a7ca8);
    r(g, 4, 10, 10, 1, 0x3a7ca8);
    r(g, 12, 6, 3, 4, 0x3a7ca8);
  },
  "Tool rack": (g) => {
    box(g, 0, 2, 20, 16, 0x4a3820);
    r(g, 2, 5, 16, 1, woodHi);
    for (const x of [3, 8, 13]) {
      r(g, x, 6, 2, 9, PAL.stoneHi);
      r(g, x - 1, 6, 4, 2, PAL.stoneLo);
    }
    r(g, 17, 6, 1, 10, wood);
  },
  "Coal sacks": (g) => {
    box(g, 1, 8, 10, 10, 0x6a5a48);
    r(g, 3, 11, 6, 4, 0x2a2a2e);
    box(g, 9, 5, 10, 13, 0x5a4a38);
    r(g, 11, 9, 6, 6, 0x2a2a2e);
  },
  "Water trough": (g) => {
    box(g, 1, 6, 18, 11, wood);
    r(g, 3, 8, 14, 6, PAL.water);
    r(g, 4, 9, 6, 1, PAL.waterHi);
  },
  Workbench: (g) => {
    table(g, 0x7a5a38);
    box(g, 4, 5, 6, 3, PAL.stoneLo);
    r(g, 12, 5, 3, 6, PAL.stoneHi);
  },
  Cupboard: (g) => {
    box(g, 1, 1, 18, 18, 0x6a4a2c);
    r(g, 2, 2, 16, 1, woodHi);
    r(g, 9, 2, 2, 16, PAL.outline);
    box(g, 3, 4, 5, 6, 0x4a3420);
    box(g, 12, 4, 5, 6, 0x4a3420);
    r(g, 8, 12, 1, 3, PAL.gold);
    r(g, 11, 12, 1, 3, PAL.gold);
  },
  Armchair: (g) => {
    box(g, 3, 3, 14, 15, 0x8a3a2a);
    r(g, 4, 4, 12, 3, 0xb8584a);
    r(g, 5, 9, 10, 7, 0xa04838);
    box(g, 1, 8, 3, 9, 0x6a2a20);
    box(g, 16, 8, 3, 9, 0x6a2a20);
  },
  "Rifle rack": (g) => {
    box(g, 1, 2, 18, 16, 0x4a3820);
    r(g, 3, 5, 14, 1, PAL.stoneLo);
    r(g, 3, 5, 14, 1, 0x1a1a1e);
    r(g, 3, 4, 14, 2, PAL.stoneLo);
    r(g, 3, 10, 14, 2, PAL.stoneLo);
    r(g, 3, 6, 4, 2, wood);
    r(g, 3, 12, 4, 2, wood);
  },
  Spyglass: (g) => {
    box(g, 2, 2, 16, 16, 0x4a3820);
    r(g, 4, 8, 12, 3, PAL.gold);
    r(g, 3, 7, 3, 5, PAL.stoneHi);
    r(g, 14, 7, 3, 5, PAL.stoneLo);
    r(g, 4, 14, 12, 2, woodHi);
  },
  Nightstand: (g) => {
    box(g, 4, 5, 12, 12, wood);
    r(g, 5, 6, 10, 1, woodHi);
    r(g, 5, 10, 10, 1, woodLo);
    r(g, 9, 12, 2, 1, PAL.gold);
    box(g, 7, 1, 6, 5, PAL.gold);
    r(g, 8, 2, 2, 2, 0xffffff, 0.6);
  },
  "Peg rack": (g) => {
    r(g, 1, 4, 18, 3, woodLo);
    for (const x of [3, 8, 13]) r(g, x, 7, 2, 3, PAL.outline);
    box(g, 12, 8, 6, 7, PAL.red); // scarf
    box(g, 3, 8, 5, 8, 0x6a5a3a);
  },
  Wardrobe: (g) => {
    box(g, 2, 1, 16, 18, 0x5a4028);
    r(g, 3, 2, 14, 1, woodHi);
    r(g, 9, 2, 2, 16, PAL.outline);
    r(g, 7, 10, 1, 3, PAL.gold);
    r(g, 12, 10, 1, 3, PAL.gold);
  },
  "Map table": (g) => {
    table(g);
    box(g, 3, 5, 14, 8, 0xe6d6a8);
    r(g, 5, 7, 6, 1, PAL.red);
    r(g, 8, 8, 1, 3, PAL.red);
    r(g, 11, 10, 4, 1, PAL.water);
  },
  "Slate board": (g) => {
    box(g, 0, 2, 20, 14, 0x6a4a2a); // frame
    r(g, 2, 4, 16, 10, 0x2a3a30); // slate
    r(g, 4, 6, 7, 1, PAL.cream, 0.8);
    r(g, 4, 9, 10, 1, PAL.cream, 0.8);
    r(g, 13, 11, 4, 1, PAL.cream, 0.6);
  },
  Lantern: (g) => {
    r(g, 9, 3, 2, 3, PAL.outline);
    box(g, 6, 6, 8, 10, PAL.outline);
    r(g, 7, 7, 6, 8, PAL.gold);
    r(g, 8, 8, 2, 3, 0xffffff, 0.6);
  },
};

/** One texture key per prop label (call once per scene; bake is idempotent). */
export function interiorPropKey(
  scene: Phaser.Scene,
  label: string,
  color: number,
): string {
  if (label === "Bed") {
    const key = `int-prop-bed-${hex(color)}`;
    // Blankets are brighter than the old frame colour so they read in the dark
    return bake(scene, key, T * U, T * U, bedDraw(shade(color, 1.9)));
  }
  const key = `int-prop-${label.toLowerCase().replace(/\W+/g, "-")}`;
  return bake(scene, key, T * U, T * U, PROPS[label] ?? PROPS.Crate!);
}
