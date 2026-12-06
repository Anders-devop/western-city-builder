/**
 * Context icons for the A button and the floating world prompt.
 * Drawn with Graphics so there's no art dependency (placeholder-friendly).
 *
 * - attack:   sword — a foe / den is in reach
 * - talk:     speech bubble — an NPC or board can be talked to
 * - read:     notice sheet — the Wanted board and anything else you read
 * - interact: chest — doors, chests, campfire, gates, pickups, anything else
 */

import Phaser from "phaser";

export type ActionKind = "attack" | "talk" | "read" | "interact";

/** Draw the icon centered on (0,0), roughly 22px across at scale 1. */
export function drawActionIcon(
  g: Phaser.GameObjects.Graphics,
  kind: ActionKind,
  fill: number,
  detail: number,
): void {
  g.clear();
  g.fillStyle(fill, 1);
  g.lineStyle(3, fill, 1);

  if (kind === "attack") {
    // Blade (upper right) → crossguard → grip + pommel (lower left)
    g.beginPath();
    g.moveTo(9, -9);
    g.lineTo(-3, 3);
    g.strokePath();
    g.lineStyle(3, fill, 1);
    g.beginPath();
    g.moveTo(-7, -1);
    g.lineTo(1, 7);
    g.strokePath();
    g.lineStyle(3, fill, 1);
    g.beginPath();
    g.moveTo(-3, 3);
    g.lineTo(-9, 9);
    g.strokePath();
    g.fillCircle(-9, 9, 2);
    // Blade tip highlight
    g.fillStyle(detail, 0.9);
    g.fillCircle(8, -8, 1);
    return;
  }

  if (kind === "talk") {
    g.fillRoundedRect(-11, -9, 22, 15, 4);
    g.fillTriangle(-5, 5, -7, 11, 2, 5);
    g.fillStyle(detail, 1);
    g.fillCircle(-5, -1.5, 1.7);
    g.fillCircle(0, -1.5, 1.7);
    g.fillCircle(5, -1.5, 1.7);
    return;
  }

  if (kind === "read") {
    // Wanted-poster sheet with text lines and a folded corner
    g.fillRoundedRect(-8, -10, 16, 20, 2);
    g.fillStyle(detail, 1);
    g.fillRect(-5, -5, 10, 2);
    g.fillRect(-5, -1, 10, 2);
    g.fillRect(-5, 3, 6, 2);
    g.fillTriangle(8, -10, 8, -5, 3, -10);
    return;
  }

  // interact — treasure chest
  g.fillRoundedRect(-10, -9, 20, 8, { tl: 5, tr: 5, bl: 0, br: 0 });
  g.fillRect(-10, -1, 20, 11);
  g.fillStyle(detail, 1);
  g.fillRect(-10, -2, 20, 2); // lid seam
  g.fillRect(-2, -3, 4, 6); // lock plate
  g.fillStyle(fill, 1);
  g.fillRect(-1, -1, 2, 3); // lock keyhole
}
