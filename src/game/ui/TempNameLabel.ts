/**
 * Temporary floating name tags (Anders 2026-12-04 clarity override).
 *
 * Prefs still ban Mae/IN/period coach banners — these are short world names
 * only, until permanent identity design lands. Easy to delete later.
 */

import Phaser from "phaser";
import type { BuildingId } from "../data/buildings";
import { Fonts, Theme } from "./theme";

/** Short building tags — catalog titles are too long for a sprite float. */
export const TEMP_BUILDING_LABEL: Record<BuildingId, string> = {
  water_tower: "Water Tower",
  campfire: "Campfire",
  stash: "Stash",
  livery_stable: "Stable",
  well: "Well",
  caravan_pad: "Pad",
  saloon: "Saloon",
  workshop: "Workshop",
  watchtower: "Tower",
  trading_post: "Post",
  maes_hut: "Mae's Hut",
  rusts_cabin: "Rust's Cabin",
  cals_cabin: "Cal's Cabin",
  homestead: "Homestead",
  schoolhouse: "School",
};

/** Name tags are off for now (Anders 2026-12-09). Flip to bring them back. */
export const SHOW_TEMP_NAME_LABELS = false;

const LABEL_DEPTH = 20;
const DEFAULT_OFFSET_Y = -36;

export interface TempNameFollow {
  label: Phaser.GameObjects.Text;
  target: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
  offsetY: number;
}

/** Plain floating name — no Board chrome, no period chips. */
export function makeTempNameLabel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  name: string,
  depth = LABEL_DEPTH,
): Phaser.GameObjects.Text {
  const label = scene.add
    .text(x, y, name, {
      fontFamily: Fonts.body,
      fontSize: "11px",
      color: Theme.ink,
      stroke: "#1a1410",
      strokeThickness: 3,
    })
    .setOrigin(0.5, 1)
    .setDepth(depth)
    .setAlpha(0.92);
  label.setVisible(SHOW_TEMP_NAME_LABELS);
  return label;
}

/** Static label above a world point (buildings). */
export function placeTempNameLabel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  name: string,
  offsetY = DEFAULT_OFFSET_Y,
): Phaser.GameObjects.Text {
  return makeTempNameLabel(scene, x, y + offsetY, name);
}

/** Follow a moving sprite each frame (NPCs / site workers). */
export function followTempNameLabel(
  label: Phaser.GameObjects.Text,
  target: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite,
  offsetY = DEFAULT_OFFSET_Y,
): void {
  if (!SHOW_TEMP_NAME_LABELS) {
    label.setVisible(false);
    return;
  }
  const visible = target.visible && target.active && target.alpha > 0.05;
  label.setVisible(visible);
  if (!visible) return;
  label.setPosition(target.x, target.y + offsetY);
}

export function syncTempNameFollowers(followers: TempNameFollow[]): void {
  for (const f of followers) {
    followTempNameLabel(f.label, f.target, f.offsetY);
  }
}
