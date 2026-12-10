/**
 * Build-menu icons: little pictures of the real thing (a well looks like a
 * well, a saloon like a saloon), drawn with Phaser graphics and baked into
 * textures `pic-<placeableId>` (64px) and `mat-<materialId>` (32px).
 * Scenery reuses the in-town `scenery-*` textures.
 */

import Phaser from "phaser";
import type { MaterialId } from "../data/materials";

type G = Phaser.GameObjects.Graphics;

const WOOD = 0x8b5a2b;
const WOOD_D = 0x5a3a1e;
const PLANK = 0xc49a6a;
const SHADOW = 0x000000;

function shadow(g: G, cx = 32, cy = 57, w = 46): void {
  g.fillStyle(SHADOW, 0.22);
  g.fillEllipse(cx, cy, w, 8);
}

function poly(g: G, pts: number[]): void {
  const p: Phaser.Types.Math.Vector2Like[] = [];
  for (let i = 0; i < pts.length; i += 2) p.push({ x: pts[i]!, y: pts[i + 1]! });
  g.fillPoints(p, true);
}

function plankLines(g: G, x: number, y: number, w: number, h: number, step: number, color: number): void {
  g.lineStyle(1, color, 0.5);
  for (let yy = y + step; yy < y + h; yy += step) {
    g.lineBetween(x, yy, x + w, yy);
  }
}

function windowPane(g: G, x: number, y: number, w = 7, h = 8): void {
  g.fillStyle(0x2a1c10, 1);
  g.fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle(0xf2d27a, 1);
  g.fillRect(x, y, w, h);
  g.lineStyle(1, 0x2a1c10, 1);
  g.lineBetween(x + w / 2, y, x + w / 2, y + h);
}

function wheel(g: G, cx: number, cy: number, r: number): void {
  g.fillStyle(WOOD_D, 1);
  g.fillCircle(cx, cy, r);
  g.fillStyle(0xc49a6a, 1);
  g.fillCircle(cx, cy, r - 2.5);
  g.fillStyle(WOOD_D, 1);
  g.fillCircle(cx, cy, r - 4.5);
  g.lineStyle(1.5, 0xc49a6a, 1);
  for (let a = 0; a < 4; a++) {
    const t = (a * Math.PI) / 4;
    g.lineBetween(
      cx - Math.cos(t) * (r - 3),
      cy - Math.sin(t) * (r - 3),
      cx + Math.cos(t) * (r - 3),
      cy + Math.sin(t) * (r - 3),
    );
  }
  g.fillStyle(0xc49a6a, 1);
  g.fillCircle(cx, cy, 1.8);
}

function smoke(g: G, x: number, y: number): void {
  g.fillStyle(0xdddddd, 0.7);
  g.fillCircle(x, y, 3);
  g.fillCircle(x + 3, y - 5, 3.5);
  g.fillCircle(x + 1, y - 10, 4);
}

const DRAW: Record<string, (g: G) => void> = {
  campfire: (g) => {
    shadow(g, 32, 56, 40);
    // stone ring
    g.fillStyle(0x7d746a, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.fillCircle(32 + Math.cos(a) * 20, 48 + Math.sin(a) * 7, 4);
    }
    // crossed logs
    g.fillStyle(WOOD_D, 1);
    poly(g, [14, 52, 18, 46, 50, 54, 46, 58]);
    poly(g, [50, 52, 46, 46, 14, 54, 18, 58]);
    g.fillStyle(WOOD, 1);
    poly(g, [15, 51, 18, 47, 49, 54, 46, 57]);
    // flames
    g.fillStyle(0xd1481f, 1);
    g.fillTriangle(20, 50, 32, 8, 44, 50);
    g.fillStyle(0xf08a24, 1);
    g.fillTriangle(24, 50, 32, 18, 40, 50);
    g.fillStyle(0xffd24a, 1);
    g.fillTriangle(28, 50, 33, 28, 38, 50);
  },
  stash: (g) => {
    shadow(g);
    g.fillStyle(PLANK, 1);
    g.fillRect(10, 26, 44, 28);
    plankLines(g, 10, 26, 44, 28, 5, WOOD_D);
    g.fillStyle(0x7a3a2a, 1);
    poly(g, [6, 28, 12, 14, 52, 14, 58, 28]);
    g.fillStyle(WOOD_D, 1);
    g.fillRect(24, 34, 16, 20);
    g.lineStyle(1.5, PLANK, 1);
    g.lineBetween(32, 34, 32, 54);
    g.fillStyle(0xd4a017, 1);
    g.fillCircle(30, 45, 1.5);
    g.fillCircle(34, 45, 1.5);
    // crate beside
    g.fillStyle(WOOD, 1);
    g.fillRect(44, 42, 12, 12);
    g.lineStyle(1.5, WOOD_D, 1);
    g.strokeRect(44, 42, 12, 12);
    g.lineBetween(44, 42, 56, 54);
  },
  well: (g) => {
    shadow(g);
    // posts + roof
    g.fillStyle(WOOD, 1);
    g.fillRect(14, 16, 5, 30);
    g.fillRect(45, 16, 5, 30);
    g.fillStyle(0x7a3a2a, 1);
    poly(g, [8, 20, 32, 4, 56, 20]);
    g.fillStyle(WOOD_D, 1);
    g.fillRect(14, 22, 36, 3);
    // rope + bucket
    g.lineStyle(1.5, 0xd9c7a3, 1);
    g.lineBetween(32, 25, 32, 36);
    g.fillStyle(WOOD, 1);
    g.fillRect(28, 36, 8, 7);
    // stone wall
    g.fillStyle(0x8a8a84, 1);
    g.fillRect(10, 42, 44, 14);
    g.fillEllipse(32, 42, 44, 10);
    g.fillStyle(0x2a5a7a, 1);
    g.fillEllipse(32, 42, 32, 6);
    g.lineStyle(1, 0x5a5a55, 1);
    g.lineBetween(10, 49, 54, 49);
    for (let x = 16; x < 54; x += 10) g.lineBetween(x, 42, x, 49);
    for (let x = 21; x < 54; x += 10) g.lineBetween(x, 49, x, 56);
  },
  caravan_pad: (g) => {
    shadow(g);
    // pad planks under
    g.fillStyle(0x6a5a48, 1);
    g.fillRect(4, 50, 56, 6);
    // bed
    g.fillStyle(WOOD, 1);
    g.fillRect(12, 34, 40, 10);
    // canvas cover
    g.fillStyle(0xe8dcc0, 1);
    g.fillRect(14, 20, 36, 14);
    g.fillEllipse(32, 20, 36, 16);
    g.lineStyle(1, 0xb8aa88, 1);
    g.lineBetween(26, 12, 26, 34);
    g.lineBetween(38, 12, 38, 34);
    // hitch
    g.fillStyle(WOOD_D, 1);
    g.fillRect(2, 40, 12, 3);
    wheel(g, 20, 46, 8);
    wheel(g, 45, 46, 8);
  },
  saloon: (g) => {
    shadow(g);
    g.fillStyle(0xa85a3a, 1);
    g.fillRect(6, 20, 52, 36);
    plankLines(g, 6, 20, 52, 36, 5, 0x5a2a1a);
    // false front
    g.fillStyle(0x7a3a2a, 1);
    g.fillRect(4, 8, 56, 12);
    poly(g, [4, 8, 14, 3, 50, 3, 60, 8]);
    g.fillStyle(0xf2e2b8, 1);
    g.fillRect(16, 9, 32, 8);
    g.fillStyle(0x7a3a2a, 1);
    g.fillRect(20, 12, 24, 2);
    // balcony
    g.fillStyle(WOOD_D, 1);
    g.fillRect(4, 28, 56, 3);
    for (let x = 8; x < 58; x += 6) g.fillRect(x, 24, 1.5, 4);
    windowPane(g, 12, 34);
    windowPane(g, 45, 34);
    // swinging doors
    g.fillStyle(0x2a1c10, 1);
    g.fillRect(24, 36, 16, 20);
    g.fillStyle(PLANK, 1);
    g.fillRect(25, 41, 6.5, 11);
    g.fillRect(32.5, 41, 6.5, 11);
  },
  workshop: (g) => {
    shadow(g);
    // chimney + smoke
    g.fillStyle(0x6a5a52, 1);
    g.fillRect(42, 8, 8, 18);
    smoke(g, 46, 7);
    g.fillStyle(0x9a8a7a, 1);
    g.fillRect(8, 26, 48, 30);
    plankLines(g, 8, 26, 48, 30, 5, 0x5a4a3a);
    g.fillStyle(0x4a4a52, 1);
    poly(g, [4, 28, 32, 12, 60, 28]);
    // gear
    g.fillStyle(0x3a3a42, 1);
    g.fillCircle(21, 40, 8);
    for (let a = 0; a < 8; a++) {
      const t = (a * Math.PI) / 4;
      g.fillRect(21 + Math.cos(t) * 8 - 2, 40 + Math.sin(t) * 8 - 2, 4, 4);
    }
    g.fillStyle(0x9a8a7a, 1);
    g.fillCircle(21, 40, 3.5);
    // door + anvil
    g.fillStyle(WOOD_D, 1);
    g.fillRect(38, 38, 12, 18);
    g.fillStyle(0x2a2a30, 1);
    g.fillRect(52, 50, 10, 3);
    g.fillRect(54, 53, 6, 4);
  },
  livery_stable: (g) => {
    shadow(g, 32, 58, 52);
    // wood frame with open front
    g.fillStyle(WOOD, 1);
    g.fillRect(6, 24, 52, 30);
    g.fillStyle(WOOD_D, 1);
    g.fillRect(12, 32, 40, 22);
    // hay + trough
    g.fillStyle(0xd8b860, 1);
    g.fillRect(16, 46, 32, 8);
    g.fillStyle(0x5a8ab0, 1);
    g.fillRect(14, 54, 36, 4);
    // roof
    g.fillStyle(0x6b4f2a, 1);
    g.fillRect(2, 16, 60, 8);
  },
  watchtower: (g) => {
    shadow(g, 32, 58, 36);
    // legs + braces
    g.fillStyle(WOOD, 1);
    g.fillRect(18, 28, 4, 30);
    g.fillRect(42, 28, 4, 30);
    g.lineStyle(2, WOOD_D, 1);
    g.lineBetween(20, 56, 44, 34);
    g.lineBetween(44, 56, 20, 34);
    g.lineBetween(20, 44, 44, 44);
    // platform + rail
    g.fillStyle(WOOD_D, 1);
    g.fillRect(12, 26, 40, 4);
    g.fillStyle(PLANK, 1);
    g.fillRect(14, 14, 36, 12);
    for (let x = 14; x < 50; x += 6) g.fillRect(x, 20, 1.5, 6);
    windowPane(g, 28, 16, 8, 6);
    // roof + flag
    g.fillStyle(0x7a3a2a, 1);
    poly(g, [10, 14, 32, 3, 54, 14]);
    g.fillStyle(WOOD_D, 1);
    g.fillRect(31, 0, 1.5, 5);
    g.fillStyle(0xd1481f, 1);
    g.fillTriangle(32.5, 0, 32.5, 4, 40, 2);
  },
  trading_post: (g) => {
    shadow(g);
    g.fillStyle(PLANK, 1);
    g.fillRect(6, 24, 52, 32);
    plankLines(g, 6, 24, 52, 32, 5, WOOD_D);
    // striped awning
    for (let i = 0; i < 8; i++) {
      g.fillStyle(i % 2 === 0 ? 0xb83a2e : 0xf2e8d0, 1);
      poly(g, [4 + i * 7, 14, 11 + i * 7, 14, 12 + i * 7, 26, 3 + i * 7, 26]);
    }
    // sign
    g.fillStyle(WOOD_D, 1);
    g.fillRect(20, 4, 24, 9);
    g.fillStyle(0xf2d27a, 1);
    g.fillCircle(32, 8.5, 3);
    windowPane(g, 10, 32, 9, 9);
    // door
    g.fillStyle(WOOD_D, 1);
    g.fillRect(40, 34, 12, 22);
    // barrel + crate
    g.fillStyle(WOOD, 1);
    g.fillRect(24, 44, 10, 12);
    g.lineStyle(1.5, WOOD_D, 1);
    g.lineBetween(24, 48, 34, 48);
    g.lineBetween(24, 52, 34, 52);
  },
  maes_hut: (g) => {
    shadow(g);
    g.fillStyle(0xb09068, 1);
    g.fillRect(12, 30, 40, 26);
    plankLines(g, 12, 30, 40, 26, 5, 0x6a5238);
    // thatch roof
    g.fillStyle(0xd4b24a, 1);
    poly(g, [4, 34, 32, 8, 60, 34]);
    g.lineStyle(1, 0x9a7a30, 1);
    for (let i = 0; i < 6; i++) g.lineBetween(10 + i * 9, 32 - i * 0, 32, 10);
    g.fillStyle(0x6a4a28, 1);
    g.fillRect(26, 40, 12, 16);
    windowPane(g, 43, 38, 6, 6);
    // flowers
    g.fillStyle(0xd96a8a, 1);
    g.fillCircle(16, 54, 2.5);
    g.fillStyle(0xf2d25a, 1);
    g.fillCircle(21, 55, 2.5);
  },
  rusts_cabin: (g) => {
    shadow(g);
    g.fillStyle(0x6a4a2a, 1);
    g.fillRect(8, 28, 48, 28);
    // log rows
    g.fillStyle(0x8b5a2b, 1);
    for (let y = 29; y < 56; y += 6) g.fillRoundedRect(8, y, 48, 5, 2);
    g.fillStyle(0x4a3a30, 1);
    g.fillRect(42, 8, 8, 18);
    smoke(g, 46, 7);
    g.fillStyle(0x3a2a20, 1);
    poly(g, [4, 30, 32, 12, 60, 30]);
    g.fillStyle(0x2a1c10, 1);
    g.fillRect(14, 38, 12, 18);
    windowPane(g, 38, 38, 9, 9);
  },
  cals_cabin: (g) => {
    shadow(g);
    g.fillStyle(0xcfae7a, 1);
    g.fillRect(8, 26, 48, 26);
    plankLines(g, 8, 26, 48, 26, 5, 0x8a6a40);
    g.fillStyle(0x3a6a8a, 1);
    poly(g, [4, 28, 32, 10, 60, 28]);
    // porch
    g.fillStyle(WOOD, 1);
    g.fillRect(6, 50, 52, 5);
    g.fillRect(8, 38, 3, 12);
    g.fillRect(53, 38, 3, 12);
    g.fillStyle(0x2a5a7a, 1);
    g.fillRect(6, 36, 52, 3);
    g.fillStyle(WOOD_D, 1);
    g.fillRect(26, 34, 12, 16);
    windowPane(g, 14, 34, 7, 7);
    windowPane(g, 43, 34, 7, 7);
  },
  homestead: (g) => {
    shadow(g);
    g.fillStyle(0xe8dcc0, 1);
    g.fillRect(8, 26, 48, 30);
    plankLines(g, 8, 26, 48, 30, 5, 0xb8aa88);
    g.fillStyle(0xa83a2e, 1);
    poly(g, [3, 28, 32, 6, 61, 28]);
    g.fillStyle(0x6a4a42, 1);
    g.fillRect(42, 8, 7, 12);
    windowPane(g, 14, 32, 8, 9);
    windowPane(g, 42, 32, 8, 9);
    g.fillStyle(WOOD_D, 1);
    g.fillRect(27, 38, 10, 18);
    g.fillStyle(0xd4a017, 1);
    g.fillCircle(35, 48, 1.2);
    // picket fence
    g.fillStyle(0xf2f2f2, 1);
    for (let x = 2; x < 14; x += 4) g.fillRect(x, 50, 2.5, 8);
    for (let x = 50; x < 62; x += 4) g.fillRect(x, 50, 2.5, 8);
  },
  schoolhouse: (g) => {
    shadow(g);
    g.fillStyle(0xe8dcc0, 1);
    g.fillRect(8, 28, 48, 28);
    plankLines(g, 8, 28, 48, 28, 5, 0xb8aa88);
    g.fillStyle(0x7a4a3a, 1);
    poly(g, [4, 30, 32, 12, 60, 30]);
    // bell cupola on the roof
    g.fillStyle(WOOD_D, 1);
    g.fillRect(28, 4, 8, 9);
    g.fillStyle(0xd4a017, 1);
    g.fillCircle(32, 10, 3);
    windowPane(g, 14, 34, 8, 9);
    windowPane(g, 42, 34, 8, 9);
    g.fillStyle(WOOD_D, 1);
    g.fillRect(27, 40, 10, 16);
  },
  road_straight: (g) => {
    g.fillStyle(0x6a5a48, 1);
    g.fillRoundedRect(6, 4, 52, 56, 4);
    g.fillStyle(0x8a7a60, 1);
    g.fillRect(8, 26, 48, 12);
    g.fillStyle(0x5a4a38, 1);
    for (let x = 12; x < 52; x += 12) g.fillRect(x, 31, 6, 3);
  },
  road_corner: (g) => {
    g.fillStyle(0x5e4e3c, 1);
    g.fillRoundedRect(6, 4, 52, 56, 4);
    g.fillStyle(0x8a7a60, 1);
    g.fillRect(8, 26, 30, 12);
    g.fillRect(26, 28, 12, 30);
    g.fillRect(26, 26, 12, 12);
    g.fillStyle(0x5a4a38, 1);
    g.fillRect(12, 31, 6, 3);
    g.fillRect(31, 46, 3, 6);
  },
};

const MAT: Record<MaterialId, (g: G) => void> = {
  wood: (g) => {
    g.fillStyle(WOOD, 1);
    g.fillRoundedRect(3, 17, 26, 8, 3);
    g.fillRoundedRect(3, 8, 26, 8, 3);
    g.fillStyle(0xd9b07a, 1);
    g.fillCircle(25, 12, 3);
    g.fillCircle(25, 21, 3);
    g.fillStyle(WOOD_D, 1);
    g.fillRoundedRect(8, 26, 20, 4, 2);
  },
  ore: (g) => {
    g.fillStyle(0x6a7482, 1);
    poly(g, [4, 26, 8, 12, 18, 6, 28, 14, 28, 26]);
    g.fillStyle(0x8e9aaa, 1);
    poly(g, [8, 12, 18, 6, 18, 16]);
    g.fillStyle(0x7ac4e8, 1);
    g.fillRect(13, 18, 4, 4);
    g.fillRect(21, 15, 3, 3);
  },
  hide: (g) => {
    g.fillStyle(0xa67c52, 1);
    poly(g, [6, 6, 12, 10, 20, 10, 26, 6, 29, 14, 25, 20, 28, 28, 20, 26, 12, 26, 4, 28, 7, 20, 3, 14]);
    g.fillStyle(0xc49a6a, 1);
    g.fillEllipse(16, 17, 10, 8);
  },
  herbs: (g) => {
    g.lineStyle(2, 0x3f6b34, 1);
    g.lineBetween(16, 29, 16, 8);
    g.fillStyle(0x5a8f4a, 1);
    g.fillEllipse(10, 14, 10, 5);
    g.fillEllipse(22, 12, 10, 5);
    g.fillEllipse(10, 21, 10, 5);
    g.fillEllipse(22, 20, 10, 5);
    g.fillEllipse(16, 6, 5, 8);
  },
  relics: (g) => {
    g.fillStyle(0xd4a017, 1);
    g.fillRect(11, 4, 10, 4);
    g.fillEllipse(16, 17, 18, 18);
    g.fillRect(12, 25, 8, 4);
    g.fillStyle(0x8a6a0a, 1);
    g.fillRect(8, 14, 16, 2);
    g.fillStyle(0xf2d25a, 1);
    g.fillEllipse(12, 15, 4, 8);
  },
  scrap: (g) => {
    g.fillStyle(0x7a7a7a, 1);
    g.fillCircle(16, 16, 10);
    for (let a = 0; a < 8; a++) {
      const t = (a * Math.PI) / 4;
      g.fillRect(16 + Math.cos(t) * 11 - 2.5, 16 + Math.sin(t) * 11 - 2.5, 5, 5);
    }
    g.fillStyle(0x2a2a2a, 1);
    g.fillCircle(16, 16, 4);
  },
};

function bake(
  scene: Phaser.Scene,
  key: string,
  size: number,
  draw: (g: G) => void,
): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 });
  draw(g);
  g.generateTexture(key, size, size);
  g.destroy();
}

/** Texture key for a placeable's menu picture. */
export function placeablePicKey(id: string): string {
  if (id.startsWith("scenery_")) return id.replace("scenery_", "scenery-");
  return `pic-${id}`;
}

export function materialPicKey(id: MaterialId): string {
  return `mat-${id}`;
}

export function makePlaceableIcons(scene: Phaser.Scene): void {
  for (const [id, draw] of Object.entries(DRAW)) {
    bake(scene, `pic-${id}`, 64, draw);
  }
  for (const [id, draw] of Object.entries(MAT)) {
    bake(scene, `mat-${id}`, 32, draw);
  }
}
