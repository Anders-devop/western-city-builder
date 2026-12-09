/**
 * JRPG-style talk window shared by Mae / Rust / Cal.
 *
 * Window pinned to the bottom of the screen with a nameplate tab on the
 * top-left corner. The body text sits on top and the player's choices are
 * laid out below it as a two-column grid of tappable tiles (a lone last
 * tile spans the full width). The window grows to fit the body text, so the
 * town stays visible above it.
 *
 * Callers set `body` text first, then call `setTiles(...)` (which lays the
 * window out).
 */

import Phaser from "phaser";
import { BOARD_RADIUS, Fonts, HUD_SAFE_TOP, SCREEN_MARGIN, Theme } from "./theme";

export type TileTone = "normal" | "muted" | "exit" | "emphasize" | "accent";

export interface JrpgTile {
  /** Label as written in dialogue code; a leading "› " is dropped on screen. */
  label: string;
  tone: TileTone;
  run: () => void;
}

interface TileObj {
  c: Phaser.GameObjects.Container;
  rect: Phaser.GameObjects.Rectangle;
  txt: Phaser.GameObjects.Text;
}

const PAD = 14;
const TILE_H = 44;
const TILE_GAP = 8;
const BODY_TILE_GAP = 12;
const MIN_BODY_H = 56;
const TAB_H = 24;
const MAX_W = 460;

export class JrpgPanel {
  readonly root: Phaser.GameObjects.Container;
  readonly body: Phaser.GameObjects.Text;

  private readonly scene: Phaser.Scene;
  private readonly plate: Phaser.GameObjects.Graphics;
  private readonly hit: Phaser.GameObjects.Rectangle;
  private readonly tab: Phaser.GameObjects.Graphics;
  private readonly nameText: Phaser.GameObjects.Text;
  private readonly maskGfx: Phaser.GameObjects.Graphics;
  private readonly tiles: TileObj[] = [];
  /** Optional free space between the text and the buttons (e.g. an icon grid). */
  private slotH = 0;
  private slotRectNow = { x: 0, y: 0, w: 0, h: 0 };
  private lastTiles: JrpgTile[] = [];
  private readonly w: number;
  private readonly x: number;
  private readonly screenH: number;
  private slide: Phaser.Tweens.Tween | null = null;

  constructor(scene: Phaser.Scene, name: string) {
    this.scene = scene;
    const { width, height } = scene.scale;
    this.screenH = height;
    this.w = Math.min(width - SCREEN_MARGIN * 2, MAX_W);
    this.x = (width - this.w) / 2;

    this.root = scene.add.container(0, 0).setDepth(1100).setScrollFactor(0);
    this.root.setVisible(false);

    // Light dim: the town stays readable above the window; swallows taps.
    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, Theme.bg, 0.3)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow */
    });

    this.plate = scene.add.graphics().setScrollFactor(0);
    this.tab = scene.add.graphics().setScrollFactor(0);
    this.hit = scene.add
      .rectangle(0, 0, this.w, 10, Theme.bg, 0.001)
      .setOrigin(0, 0)
      .setInteractive()
      .setScrollFactor(0);

    this.nameText = scene.add
      .text(0, 0, name, {
        fontFamily: Fonts.display,
        fontSize: "15px",
        color: Theme.ink,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0);

    this.body = scene.add
      .text(this.x + PAD, 0, "", {
        fontFamily: Fonts.body,
        fontSize: "14px",
        color: Theme.ink,
        lineSpacing: 5,
        wordWrap: { width: this.w - PAD * 2 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.maskGfx = scene.make.graphics({ x: 0, y: 0 });
    this.maskGfx.setScrollFactor(0);
    this.body.setMask(this.maskGfx.createGeometryMask());

    this.root.add([dim, this.plate, this.hit, this.tab, this.nameText, this.body]);
  }

  /** Show the window with a short slide-up. */
  show(): void {
    this.root.setVisible(true);
    this.slide?.stop();
    this.root.setY(36);
    this.root.setAlpha(0.2);
    this.slide = this.scene.tweens.add({
      targets: this.root,
      y: 0,
      alpha: 1,
      duration: 130,
      ease: "Sine.easeOut",
    });
  }

  hide(): void {
    this.slide?.stop();
    this.slide = null;
    this.root.setY(0);
    this.root.setAlpha(1);
    this.clearTiles();
    this.root.setVisible(false);
  }

  destroy(): void {
    this.slide?.stop();
    this.body.clearMask(true);
    this.maskGfx.destroy();
    this.root.destroy(true);
  }

  clearTiles(): void {
    for (const t of this.tiles) {
      t.c.setVisible(false);
      t.rect.removeAllListeners("pointerdown");
    }
  }

  /** Lay the window out for the current body text and these choices. */
  setTiles(options: JrpgTile[]): void {
    this.lastTiles = options;
    this.clearTiles();
    const n = options.length;
    const rows = Math.ceil(n / 2);
    const tilesH = rows * TILE_H + Math.max(0, rows - 1) * TILE_GAP;
    const inner = this.w - PAD * 2;
    const halfW = (inner - TILE_GAP) / 2;

    const bottom = this.screenH - SCREEN_MARGIN;
    const maxWindowH = this.screenH - HUD_SAFE_TOP - SCREEN_MARGIN - TAB_H;
    const slotGap = this.slotH > 0 ? BODY_TILE_GAP : 0;
    const chromeH = PAD + BODY_TILE_GAP + this.slotH + slotGap + tilesH + PAD;
    const bodyMax = Math.max(MIN_BODY_H, maxWindowH - chromeH);
    const bodyH = Math.min(bodyMax, Math.max(MIN_BODY_H, this.body.height));
    const winH = chromeH + bodyH;
    const top = bottom - winH;

    // Plate (same wood / brass language as drawBoardChrome)
    const g = this.plate;
    g.clear();
    g.fillStyle(Theme.panel, 0.97);
    g.fillRoundedRect(this.x, top, this.w, winH, BOARD_RADIUS);
    g.lineStyle(2, Theme.accent, 1);
    g.strokeRoundedRect(this.x, top, this.w, winH, BOARD_RADIUS);
    g.lineStyle(1, Theme.inkMuted, 0.45);
    g.strokeRoundedRect(this.x + 3, top + 3, this.w - 6, winH - 6, 4);
    g.fillStyle(Theme.accent, 1);
    for (const [nx, ny] of [
      [this.x + 6, top + 6],
      [this.x + this.w - 10, top + 6],
      [this.x + 6, top + winH - 10],
      [this.x + this.w - 10, top + winH - 10],
    ] as const) {
      g.fillRect(nx, ny, 4, 4);
    }

    this.hit.setPosition(this.x, top).setSize(this.w, winH);
    if (this.hit.input?.hitArea instanceof Phaser.Geom.Rectangle) {
      this.hit.input.hitArea.setSize(this.w, winH);
    }

    // Nameplate tab above the top-left corner
    const tabW = Math.max(64, this.nameText.width + 28);
    const tabX = this.x + 12;
    const tabY = top - TAB_H + 2;
    this.tab.clear();
    this.tab.fillStyle(Theme.panelRaised, 1);
    this.tab.fillRoundedRect(tabX, tabY, tabW, TAB_H, { tl: 6, tr: 6, bl: 0, br: 0 });
    this.tab.lineStyle(2, Theme.accent, 1);
    this.tab.strokeRoundedRect(tabX, tabY, tabW, TAB_H, { tl: 6, tr: 6, bl: 0, br: 0 });
    this.nameText.setPosition(tabX + 14, tabY + TAB_H / 2);

    // Body text + clip
    const bodyTop = top + PAD;
    this.body.setY(bodyTop);
    this.maskGfx.clear();
    this.maskGfx.fillStyle(0xffffff, 1);
    this.maskGfx.fillRect(this.x + 6, bodyTop, this.w - 12, bodyH);

    // Tiles
    const slotTop = bodyTop + bodyH + BODY_TILE_GAP;
    this.slotRectNow = { x: this.x + PAD, y: slotTop, w: inner, h: this.slotH };
    const tilesTop = slotTop + this.slotH + slotGap;
    options.forEach((opt, i) => {
      const obj = this.tileAt(i);
      const row = Math.floor(i / 2);
      const col = i % 2;
      const lastLone = i === n - 1 && n % 2 === 1;
      const tw = lastLone ? inner : halfW;
      const tx = this.x + PAD + (lastLone ? 0 : col * (halfW + TILE_GAP));
      const ty = tilesTop + row * (TILE_H + TILE_GAP);

      obj.c.setPosition(tx + tw / 2, ty + TILE_H / 2).setVisible(true);
      obj.rect.setSize(tw, TILE_H);
      if (obj.rect.input?.hitArea instanceof Phaser.Geom.Rectangle) {
        obj.rect.input.hitArea.setSize(tw, TILE_H);
      }
      obj.txt.setWordWrapWidth(tw - 16);
      obj.txt.setText(opt.label.replace(/^›\s*/, ""));
      this.styleTile(obj, opt.tone);
      obj.rect.on("pointerdown", () => opt.run());
    });
  }

  /** Reserve this much height between the text and the buttons. 0 = none. */
  setSlotHeight(h: number): void {
    this.slotH = Math.max(0, h);
  }

  /** Where the reserved slot sits, from the last layout. */
  slotRect(): { x: number; y: number; w: number; h: number } {
    return this.slotRectNow;
  }

  /** Re-lay the window with the current buttons (after the slot changes). */
  relayout(): void {
    this.setTiles(this.lastTiles);
  }

  private tileAt(i: number): TileObj {
    const existing = this.tiles[i];
    if (existing) return existing;
    const rect = this.scene.add
      .rectangle(0, 0, 100, TILE_H, Theme.panelRaised, 1)
      .setInteractive({ useHandCursor: true });
    const txt = this.scene.add
      .text(0, 0, "", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        align: "center",
      })
      .setOrigin(0.5);
    const c = this.scene.add.container(0, 0, [rect, txt]).setScrollFactor(0);
    c.setVisible(false);
    this.root.add(c);
    const obj = { c, rect, txt };
    this.tiles[i] = obj;
    return obj;
  }

  private styleTile(t: TileObj, tone: TileTone): void {
    switch (tone) {
      case "emphasize":
        t.rect.setFillStyle(Theme.success, 1).setStrokeStyle(2, Theme.accent, 1);
        t.txt.setColor(Theme.ink);
        break;
      case "accent":
        t.rect.setFillStyle(Theme.panelRaised, 1).setStrokeStyle(1, Theme.accent, 0.8);
        t.txt.setColor(Theme.accentCss);
        break;
      case "muted":
        t.rect.setFillStyle(Theme.panel, 1).setStrokeStyle(1, Theme.inkMuted, 0.35);
        t.txt.setColor(Theme.inkMutedCss);
        break;
      case "exit":
        t.rect.setFillStyle(Theme.bg, 1).setStrokeStyle(1, Theme.inkMuted, 0.35);
        t.txt.setColor(Theme.inkMutedCss);
        break;
      default:
        t.rect.setFillStyle(Theme.panelRaised, 1).setStrokeStyle(1, Theme.inkMuted, 0.6);
        t.txt.setColor(Theme.ink);
    }
  }
}
