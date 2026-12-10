/**
 * Context icons for the A button and the floating world prompt.
 * Drawn with Graphics so there's no art dependency (placeholder-friendly).
 *
 * - attack:   sword — a foe / den is in reach
 * - chop:     axe — a tree you can fell
 * - mine:     pickaxe — ore you can mine
 * - talk:     speech bubble — an NPC or board can be talked to
 * - read:     open book — the Wanted board and anything else you read
 * - enter:    doorway with arrow — change scene (house, Forest, Cave, back out)
 * - interact: open hand — chests, campfire, pickups, anything you touch
 */

import Phaser from "phaser";

export type ActionKind = "attack" | "chop" | "mine" | "talk" | "read" | "enter" | "interact";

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

  if (kind === "chop") {
    // Axe: wooden haft (lower left to upper right) with a wide blade on top
    g.lineStyle(3, fill, 1);
    g.beginPath();
    g.moveTo(-8, 10);
    g.lineTo(5, -6);
    g.strokePath();
    g.fillPoints(
      [
        new Phaser.Geom.Point(1, -11),
        new Phaser.Geom.Point(10, -8),
        new Phaser.Geom.Point(11, 1),
        new Phaser.Geom.Point(5, -2),
        new Phaser.Geom.Point(2, -6),
      ],
      true,
    );
    g.fillStyle(detail, 0.9);
    g.fillRect(6, -6, 3, 1.5); // blade edge glint
    return;
  }

  if (kind === "mine") {
    // Pickaxe: haft down the middle, curved double-pointed head across the top
    g.lineStyle(3, fill, 1);
    g.beginPath();
    g.moveTo(-6, 11);
    g.lineTo(4, -5);
    g.strokePath();
    g.beginPath();
    g.moveTo(-10, -3);
    g.lineTo(-3, -9);
    g.lineTo(5, -9);
    g.lineTo(11, -3);
    g.strokePath();
    g.fillStyle(detail, 0.9);
    g.fillCircle(-10, -3, 1.2);
    g.fillCircle(11, -3, 1.2);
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
    // Open book: two page spreads meeting at the spine, with text lines
    g.fillPoints(
      [
        new Phaser.Geom.Point(-11, -7),
        new Phaser.Geom.Point(-1, -5),
        new Phaser.Geom.Point(-1, 9),
        new Phaser.Geom.Point(-11, 7),
      ],
      true,
    );
    g.fillPoints(
      [
        new Phaser.Geom.Point(11, -7),
        new Phaser.Geom.Point(1, -5),
        new Phaser.Geom.Point(1, 9),
        new Phaser.Geom.Point(11, 7),
      ],
      true,
    );
    g.fillRect(-1, -6, 2, 15); // spine
    g.fillStyle(detail, 1);
    g.fillRect(-9, -2, 6, 1.5);
    g.fillRect(-9, 1, 6, 1.5);
    g.fillRect(-9, 4, 6, 1.5);
    g.fillRect(3, -2, 6, 1.5);
    g.fillRect(3, 1, 6, 1.5);
    g.fillRect(3, 4, 6, 1.5);
    return;
  }

  if (kind === "enter") {
    // Arched doorway with an arrow cut through it
    g.fillRoundedRect(-9, -11, 18, 22, { tl: 9, tr: 9, bl: 0, br: 0 });
    g.fillStyle(detail, 1);
    g.fillRect(-6, -1, 8, 2.5); // arrow shaft
    g.fillTriangle(1, -5, 1, 6, 7, 0.75); // arrow head
    return;
  }

  // interact — open hand (reach out and touch)
  g.fillRoundedRect(-6, -1, 12, 11, 4); // palm
  g.fillRoundedRect(-6, -9, 3, 12, 1.5); // index
  g.fillRoundedRect(-2.5, -11, 3, 14, 1.5); // middle
  g.fillRoundedRect(1, -10, 3, 13, 1.5); // ring
  g.fillRoundedRect(4.5, -7, 3, 10, 1.5); // little
  g.fillRoundedRect(-11, 1, 7, 3.5, 1.7); // thumb
  g.fillStyle(detail, 1);
  g.fillRect(-4, 6, 8, 1.2); // wrist crease
}
