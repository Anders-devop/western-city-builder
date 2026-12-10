/**
 * Small pixel signs that name a building by its icon. Each sign is drawn on the
 * front face, so it is only seen when that face is in view (see frontFaceAlpha).
 */
import type { BuildingId } from "../data/buildings";

/**
 * 5x5 icon per building. '#' is ink. Only buildings a period Western town would
 * have signed get an icon: the Saloon, the Trading Post, the Workshop (smith) and the
 * Livery. Homes, cabins, wells, stashes, the lookout and the campfire get none.
 */
const GLYPHS: Partial<Record<BuildingId, string[]>> = {
  saloon: ["..#..", ".###.", ".###.", ".###.", "..#.."],
  workshop: ["#####", "..#..", "..#..", "..#..", "..#.."],
  trading_post: [".###.", "#.#.#", "#####", "#.#.#", ".###."],
  livery_stable: ["#...#", "#...#", "#...#", "#...#", "##.##"],
};

const CELL = 2;
// A tall board that stands upright on the front, like a shop sign on a post.
const BOARD_W = 14;
const BOARD_H = 24;
const PAD_X = (BOARD_W - 10) / 2;
const PAD_Y = (BOARD_H - 10) / 2;

/** Bake the sign texture for a building. Returns its key, or null when it has no icon. */
export function buildingSignKey(scene: Phaser.Scene, id: BuildingId): string | null {
  const glyph = GLYPHS[id];
  if (!glyph) return null;
  const key = `sign-${id}`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({ x: 0, y: 0 });
  // outline, then a wooden board with a light left edge and a dark right edge
  g.fillStyle(0x2a1a0e, 1).fillRect(0, 0, BOARD_W, BOARD_H);
  g.fillStyle(0x7a5232, 1).fillRect(1, 1, BOARD_W - 2, BOARD_H - 2);
  g.fillStyle(0x9a6a40, 1).fillRect(1, 1, 2, BOARD_H - 2);
  g.fillStyle(0x5a3a22, 1).fillRect(BOARD_W - 3, 1, 2, BOARD_H - 2);
  // two brass nails top and bottom, and a bracket where it hangs
  g.fillStyle(0xd4a017, 1).fillRect(6, 3, 2, 2).fillRect(6, BOARD_H - 5, 2, 2);
  g.fillStyle(0x2a1a0e, 1).fillRect(BOARD_W / 2 - 1, 0, 2, 1);
  // icon
  glyph.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch !== "#") return;
      g.fillStyle(0xf2dfb0, 1).fillRect(PAD_X + x * CELL, PAD_Y + y * CELL, CELL, CELL);
    });
  });
  g.generateTexture(key, BOARD_W, BOARD_H);
  g.destroy();
  return key;
}
