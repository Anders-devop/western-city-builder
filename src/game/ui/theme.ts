/**
 * D1 — Saloon Board visual language (shared with D2 coach scraps).
 * Warm wood panels, cream ledger ink, brass scrap accents.
 */

import Phaser from "phaser";

/** Palette tokens (Phaser hex + CSS where text needs a string). */
export const Theme = {
  bg: 0x1a1410,
  panel: 0x2e2118,
  panelRaised: 0x3d2a1a,
  ink: "#F3E6D0",
  inkMuted: 0xc4a574,
  inkMutedCss: "#C4A574",
  accent: 0xd4a05a,
  accentHot: 0xe8b86d,
  danger: 0xa63d2e,
  success: 0x5f7a45,
  /** CSS helpers for scene clear / text that need #hex */
  bgCss: "#1A1410",
  panelCss: "#2E2118",
  panelRaisedCss: "#3D2A1A",
  accentCss: "#D4A05A",
  dangerCss: "#A63D2E",
  successCss: "#5F7A45",
} as const;

/** Display = titles / nameplates; Body = HUD + dialogue. */
export const Fonts = {
  display: '"Alfa Slab One", Georgia, serif',
  body: '"Karla", "Trebuchet MS", sans-serif',
} as const;

export const BOARD_RADIUS = 6;
export const BOARD_HEADER_H = 30;
/** Bottom chrome clearance for smaller A (no always-on stick); brief ~64–72. */
export const CONTROLS_CLEAR_BOTTOM = 68;
export const SCREEN_MARGIN = 12;
/** Top HUD band (HP / pack) — keep coach scraps below this. */
export const HUD_SAFE_TOP = 88;

export interface BoardChromeOpts {
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  scrollFactor?: number;
  headerHeight?: number;
  alpha?: number;
}

/**
 * Shared Board recipe: outer plate + inset route + header strip + corner nails.
 * Returns the Graphics plate (caller owns destroy / visibility).
 */
export function drawBoardChrome(
  scene: Phaser.Scene,
  opts: BoardChromeOpts,
): Phaser.GameObjects.Graphics {
  const {
    x,
    y,
    width,
    height,
    depth,
    scrollFactor = 0,
    headerHeight = BOARD_HEADER_H,
    alpha = 0.96,
  } = opts;

  const g = scene.add.graphics().setDepth(depth).setScrollFactor(scrollFactor);

  // 1. Outer plate
  g.fillStyle(Theme.panel, alpha);
  g.fillRoundedRect(x, y, width, height, BOARD_RADIUS);
  g.lineStyle(2, Theme.accent, 1);
  g.strokeRoundedRect(x, y, width, height, BOARD_RADIUS);

  // 2. Inner inset (routed wood)
  g.lineStyle(1, Theme.inkMuted, 0.45);
  g.strokeRoundedRect(x + 3, y + 3, width - 6, height - 6, 4);

  // 3. Header strip
  g.fillStyle(Theme.panelRaised, 1);
  g.fillRect(x + 2, y + 2, width - 4, headerHeight);

  // 4. Corner nails (4×4, inset 6px)
  g.fillStyle(Theme.accent, 1);
  const nail = 4;
  const inset = 6;
  g.fillRect(x + inset, y + inset, nail, nail);
  g.fillRect(x + width - inset - nail, y + inset, nail, nail);
  g.fillRect(x + inset, y + height - inset - nail, nail, nail);
  g.fillRect(x + width - inset - nail, y + height - inset - nail, nail, nail);

  return g;
}
