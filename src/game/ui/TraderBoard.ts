/**
 * Trader Board (WES-98) — buy (and one sell) soft mats at the Trading Post.
 * Same D1 Board chrome as Mae / Barkeeper / Wanted.
 * Home is short talk; "Shop" opens an icon grid like the Craft board.
 * Opens on floating A when the settled trader is present (Day porch or Eve counter).
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
import { canAfford, formatMissingMaterials, MATERIAL_ICON } from "../data/materials";
import {
  TRADER_DEALS,
  discountedShopPay,
  formatTradeCost,
  formatTradeGain,
  payWasDiscounted,
  type TraderDeal,
} from "../data/traderShop";
import { GameState } from "../GameState";
import { residentTownHint } from "../systems/prosperity";
import { Fonts, Theme } from "./theme";

export type TraderBoardResult = "close" | "traded";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

interface DealTileView {
  root: Phaser.GameObjects.Container;
  plate: Phaser.GameObjects.Rectangle;
  rim: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  cost: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
}

const TILE_W = 88;
const TILE_H = 84;
const TILE_GAP_X = 12;
const TILE_GAP_Y = 10;
const TILE_COLS = 2;

export class TraderBoard {
  private readonly scene: Phaser.Scene;
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private tiles: DealTileView[] = [];
  private open = false;
  private onDone: ((result: TraderBoardResult) => void) | null = null;
  private lastResult: TraderBoardResult = "close";

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.panel = new JrpgPanel(scene, "TRADER");
    this.body = this.panel.body;
    for (let i = 0; i < TRADER_DEALS.length; i++) {
      this.tiles.push(this.makeTileSlot());
    }
  }

  isOpen(): boolean {
    return this.open;
  }

  show(onDone: (result: TraderBoardResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.panel.show();
    this.showHome();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.clearOptions();
    this.hideTiles();
    this.panel.hide();
  }

  destroy(): void {
    this.panel.destroy();
  }

  private discountSteps(): number {
    return GameState.tradeDiscountSteps();
  }

  private makeTileSlot(): DealTileView {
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
    const hit = this.scene.add
      .rectangle(0, 0, Math.max(TILE_W, 48), Math.max(TILE_H, 48), Theme.bg, 0.001)
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0);
    const root = this.scene.add.container(0, 0, [rim, plate, icon, cost, hit]);
    root.setVisible(false).setScrollFactor(0);
    this.panel.root.add(root);
    return { root, plate, rim, icon, cost, hit };
  }

  private showHome(): void {
    this.hideTiles();
    this.body.setText("Fair scales, fair trades.\nWhat are you after?");
    this.setOptions([
      {
        label: "› Shop",
        emphasize: true,
        run: () => this.showShop(),
      },
      {
        label: "› How's the town?",
        run: () => this.showTownHint(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private showShop(): void {
    const steps = this.discountSteps();
    this.body.setText(
      steps > 0
        ? "Tap an item to see the trade.\nYour Trading Post discount applies."
        : "Tap an item to see the trade.\nTrades only. No coins in Dustwell.",
    );
    this.setOptions([
      { label: "› Back", run: () => this.showHome() },
      { label: "› Goodbye", run: () => this.finish(this.lastResult) },
    ]);
    this.renderTileGrid();
  }

  private renderTileGrid(): void {
    this.hideTiles();
    const steps = this.discountSteps();
    const rows = Math.max(1, Math.ceil(TRADER_DEALS.length / TILE_COLS));
    const gridW = TILE_COLS * TILE_W + (TILE_COLS - 1) * TILE_GAP_X;
    const gridH = rows * TILE_H + (rows - 1) * TILE_GAP_Y;
    this.panel.setSlotHeight(gridH + 8);
    this.panel.relayout();
    const slot = this.panel.slotRect();
    const originX = slot.x + slot.w / 2 - gridW / 2 + TILE_W / 2;
    const top = slot.y + (slot.h - gridH) / 2;

    TRADER_DEALS.forEach((deal, i) => {
      const view = this.tiles[i];
      if (!view) return;
      const col = i % TILE_COLS;
      const row = Math.floor(i / TILE_COLS);
      const x = originX + col * (TILE_W + TILE_GAP_X);
      const y = top + TILE_H / 2 + row * (TILE_H + TILE_GAP_Y);
      const pay = discountedShopPay(deal.pay, steps);
      const afford = canAfford(GameState.data.inventory, pay);
      const getKey = (Object.keys(deal.get)[0] ?? "wood") as keyof typeof MATERIAL_ICON;
      this.bindTile(view, {
        x,
        y,
        iconKey: MATERIAL_ICON[getKey] ?? "icon-mat-wood",
        cost: formatTradeGain(deal.get),
        muted: !afford,
        onTap: () => this.showDeal(deal),
      });
    });
  }

  private bindTile(
    view: DealTileView,
    t: { x: number; y: number; iconKey: string; cost: string; muted: boolean; onTap: () => void },
  ): void {
    view.root.setPosition(t.x, t.y).setVisible(true);
    view.icon.setTexture(t.iconKey).setDisplaySize(40, 40);
    view.icon.setAlpha(t.muted ? 0.4 : 1);
    view.cost.setText(t.cost);
    view.cost.setColor(t.muted ? "#8a7050" : Theme.inkMutedCss);
    view.plate.setFillStyle(Theme.panelRaised, t.muted ? 0.55 : 1);
    view.hit.removeAllListeners("pointerdown");
    view.hit.on("pointerdown", t.onTap);
  }

  private hideTiles(): void {
    for (const view of this.tiles) {
      view.root.setVisible(false);
      view.hit.removeAllListeners("pointerdown");
    }
    if (this.panel.slotRect().h > 0) {
      this.panel.setSlotHeight(0);
      this.panel.relayout();
    }
  }

  private showTownHint(): void {
    GameState.recomputeProsperity({ persist: true });
    this.hideTiles();
    this.body.setText(residentTownHint("trader", GameState.prosperityScore()));
    this.setOptions([
      { label: "› Back", run: () => this.showHome() },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private showDeal(deal: TraderDeal): void {
    this.hideTiles();
    const basePay = deal.pay;
    const pay = discountedShopPay(basePay, this.discountSteps());
    const discounted = payWasDiscounted(basePay, pay);
    const payTxt = formatTradeCost(pay);
    const getTxt = formatTradeGain(deal.get);
    const afford = canAfford(GameState.data.inventory, pay);
    const fairLine = discounted
      ? `Discounted price (normally ${formatTradeCost(basePay)}).`
      : "Standard price.";

    this.body.setText(
      `${deal.title}\n\n${deal.blurb}\n\nPay: ${payTxt}\nGet: ${getTxt}\n${fairLine}\n\n${
        afford ? "You have the materials." : "You don't have the materials for this one."
      }`,
    );

    const opts: MenuOption[] = [];
    if (afford) {
      opts.push({
        label: deal.kind === "sell" ? `› Sell for ${getTxt}` : `› Pay ${payTxt}`,
        emphasize: true,
        run: () => {
          const result = GameState.tradeAtTrader(deal.id);
          if (!result.ok) {
            this.body.setText(result.message);
            this.setOptions([{ label: "› Back", run: () => this.showShop() }]);
            return;
          }
          this.lastResult = "traded";
          this.body.setText(
            `Trade complete.\n\nGave: ${formatTradeCost(result.paid)}\nGot: ${formatTradeGain(result.gained)}`,
          );
          this.setOptions([
            { label: "› Trade again", run: () => this.showShop() },
            { label: "› Goodbye", run: () => this.finish("traded") },
          ]);
        },
      });
    } else {
      opts.push({
        label: "› Not enough materials",
        muted: true,
        run: () => {
          this.body.setText(
            `You still need:\n\n${formatMissingMaterials(GameState.data.inventory, pay)}`,
          );
          this.setOptions([
            { label: "› See other trades", run: () => this.showShop() },
            { label: "› Goodbye", run: () => this.finish(this.lastResult) },
          ]);
        },
      });
    }
    opts.push({ label: "› See other trades", run: () => this.showShop() });
    opts.push({ label: "› Goodbye", run: () => this.finish(this.lastResult) });
    this.setOptions(opts.slice(0, 5));
  }

  private setOptions(options: MenuOption[]): void {
    this.panel.setTiles(
      options.map((opt) => ({
        label: opt.label,
        tone: opt.muted || opt.label.includes("Not enough materials")
          ? "muted"
          : opt.emphasize
            ? "emphasize"
            : opt.label.includes("Goodbye")
              ? "exit"
              : "normal",
        run: opt.run,
      })),
    );
  }

  private clearOptions(): void {
    this.panel.clearTiles();
  }

  private finish(result: TraderBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
