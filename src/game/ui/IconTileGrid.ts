/**
 * Icon tile grid shown inside a JrpgPanel's reserved slot (Craft / shop menus).
 * Tiles are built once and reused; hide() puts them away.
 */

import Phaser from "phaser";
import type { JrpgPanel } from "./jrpgPanel";
import { Fonts, Theme } from "./theme";

export interface IconTile {
  iconKey: string;
  caption: string;
  muted?: boolean;
  /** Trade tile: pay icon → get icon in place of the single icon. */
  trade?: { payIconKey: string; getIconKey: string };
  onTap: () => void;
}

interface TileView {
  root: Phaser.GameObjects.Container;
  plate: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  payIcon: Phaser.GameObjects.Image;
  arrow: Phaser.GameObjects.Text;
  getIcon: Phaser.GameObjects.Image;
  cost: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
}

const TILE_W = 88;
const TILE_H = 84;
const GAP_X = 12;
const GAP_Y = 10;
const COLS = 2;

export class IconTileGrid {
  private readonly scene: Phaser.Scene;
  private readonly panel: JrpgPanel;
  private tiles: TileView[] = [];

  constructor(scene: Phaser.Scene, panel: JrpgPanel, maxTiles: number) {
    this.scene = scene;
    this.panel = panel;
    for (let i = 0; i < maxTiles; i++) this.tiles.push(this.makeTile());
  }

  /** Reserve the grid's height in the panel and place the tiles in it. */
  render(items: IconTile[]): void {
    this.hide();
    const rows = Math.max(1, Math.ceil(items.length / COLS));
    const gridW = COLS * TILE_W + (COLS - 1) * GAP_X;
    const gridH = rows * TILE_H + (rows - 1) * GAP_Y;
    // Set the slot before the footer is laid out; the caller sets the footer first.
    this.panel.setSlotHeight(gridH + 8);
    this.panel.relayout();
    const slot = this.panel.slotRect();
    const originX = slot.x + slot.w / 2 - gridW / 2 + TILE_W / 2;
    const top = slot.y + (slot.h - gridH) / 2;

    items.forEach((item, i) => {
      const view = this.tiles[i];
      if (!view) return;
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      this.bind(view, {
        ...item,
        x: originX + col * (TILE_W + GAP_X),
        y: top + TILE_H / 2 + row * (TILE_H + GAP_Y),
      });
    });
  }

  hide(): void {
    for (const view of this.tiles) {
      view.root.setVisible(false);
      view.hit.removeAllListeners("pointerdown");
      // A hidden tile must not keep catching taps meant for the footer buttons.
      view.hit.disableInteractive();
    }
    if (this.panel.slotRect().h > 0) {
      this.panel.setSlotHeight(0);
      this.panel.relayout();
    }
  }

  private makeTile(): TileView {
    const plate = this.scene.add
      .rectangle(0, 0, TILE_W, TILE_H, Theme.panelRaised, 1)
      .setStrokeStyle(2, Theme.inkMuted, 0.55)
      .setScrollFactor(0);
    const rim = this.scene.add
      .rectangle(0, 0, TILE_W + 4, TILE_H + 4, Theme.accent, 0)
      .setStrokeStyle(2, Theme.accent, 0)
      .setScrollFactor(0);
    const icon = this.scene.add
      .image(0, -12, "icon-mat-wood")
      .setDisplaySize(40, 40)
      .setScrollFactor(0);
    const payIcon = this.scene.add
      .image(-22, -12, "icon-mat-wood")
      .setDisplaySize(30, 30)
      .setVisible(false)
      .setScrollFactor(0);
    const arrow = this.scene.add
      .text(0, -12, "→", {
        fontFamily: Fonts.body,
        fontSize: "16px",
        color: Theme.inkMutedCss,
      })
      .setOrigin(0.5)
      .setVisible(false)
      .setScrollFactor(0);
    const getIcon = this.scene.add
      .image(22, -12, "icon-mat-wood")
      .setDisplaySize(30, 30)
      .setVisible(false)
      .setScrollFactor(0);
    const cost = this.scene.add
      .text(0, 22, "", {
        fontFamily: Fonts.body,
        fontSize: "10px",
        lineSpacing: -2,
        color: Theme.inkMutedCss,
        align: "center",
        wordWrap: { width: TILE_W - 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    // Invisible hit area ≥44px for phone taps
    const hit = this.scene.add
      .rectangle(0, 0, Math.max(TILE_W, 48), Math.max(TILE_H, 48), Theme.bg, 0.001)
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0);
    const root = this.scene.add.container(0, 0, [
      rim,
      plate,
      icon,
      payIcon,
      arrow,
      getIcon,
      cost,
      hit,
    ]);
    root.setVisible(false).setScrollFactor(0);
    this.panel.root.add(root);
    return { root, plate, icon, payIcon, arrow, getIcon, cost, hit };
  }

  private bind(view: TileView, t: IconTile & { x: number; y: number }): void {
    view.root.setPosition(t.x, t.y).setVisible(true);
    const alpha = t.muted ? 0.4 : 1;
    if (t.trade) {
      view.icon.setVisible(false);
      view.payIcon
        .setTexture(t.trade.payIconKey)
        .setDisplaySize(30, 30)
        .setAlpha(alpha)
        .setVisible(true);
      view.arrow.setVisible(true);
      view.getIcon
        .setTexture(t.trade.getIconKey)
        .setDisplaySize(30, 30)
        .setAlpha(alpha)
        .setVisible(true);
    } else {
      view.icon.setVisible(true).setTexture(t.iconKey).setDisplaySize(40, 40);
      view.icon.setAlpha(alpha);
      view.payIcon.setVisible(false);
      view.arrow.setVisible(false);
      view.getIcon.setVisible(false);
    }
    view.cost.setText(t.caption);
    view.cost.setColor(t.muted ? "#8a7050" : Theme.inkMutedCss);
    view.plate.setFillStyle(Theme.panelRaised, t.muted ? 0.55 : 1);
    view.hit.setInteractive({ useHandCursor: true });
    view.hit.removeAllListeners("pointerdown");
    view.hit.on("pointerdown", t.onTap);
  }
}
