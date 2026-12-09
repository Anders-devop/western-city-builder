/**
 * Trader Board (WES-98) — buy (and one sell) soft mats at the Trading Post.
 * Same D1 Board chrome as Mae / Barkeeper / Wanted.
 * Opens on floating A when the settled trader is present (Day porch or Eve counter).
 */

import Phaser from "phaser";
import { canAfford, formatMissingMaterials } from "../data/materials";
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
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

export type TraderBoardResult = "close" | "traded";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

const MAX_CHOICES = 5;

export class TraderBoard {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private onDone: ((result: TraderBoardResult) => void) | null = null;
  private lastResult: TraderBoardResult = "close";

  private readonly panelW: number;
  private readonly panelH: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly optionsTop: number;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 340);
    this.panelH = Math.min(400, height - 180);
    this.cx = width / 2;
    this.cy = Math.min(height * 0.38, height - this.panelH / 2 - 100);
    this.optionsTop = this.cy + this.panelH / 2 - 48;

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, Theme.bg, 0.55)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow */
    });

    const panelX = this.cx - this.panelW / 2;
    const panelY = this.cy - this.panelH / 2;
    const chrome = drawBoardChrome(scene, {
      x: panelX,
      y: panelY,
      width: this.panelW,
      height: this.panelH,
      depth: 0,
      scrollFactor: 0,
      headerHeight: BOARD_HEADER_H,
      alpha: 0.96,
    });
    chrome.setScrollFactor(0);

    const panelHit = scene.add
      .rectangle(this.cx, this.cy, this.panelW, this.panelH, Theme.bg, 0.001)
      .setInteractive()
      .setScrollFactor(0);

    const title = scene.add
      .text(panelX + 14, panelY + 7, "TRADER", {
        fontFamily: Fonts.display,
        fontSize: "16px",
        color: Theme.ink,
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.body = scene.add
      .text(panelX + 14, panelY + BOARD_HEADER_H + 10, "", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        lineSpacing: 5,
        wordWrap: { width: this.panelW - 28 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.root.add([dim, chrome, panelHit, title, this.body]);

    for (let i = 0; i < MAX_CHOICES; i++) {
      const t = scene.add
        .text(this.cx, this.optionsTop, "", {
          fontFamily: Fonts.body,
          fontSize: "13px",
          color: Theme.ink,
          backgroundColor: Theme.panelRaisedCss,
          padding: { x: 12, y: 8 },
          align: "center",
          wordWrap: { width: this.panelW - 40 },
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });
      this.optionTexts.push(t);
      this.root.add(t);
    }
  }

  isOpen(): boolean {
    return this.open;
  }

  show(onDone: (result: TraderBoardResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.root.setVisible(true);
    this.showHome();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.clearOptions();
    this.root.setVisible(false);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  private discountSteps(): number {
    return GameState.tradeDiscountSteps();
  }

  private showHome(): void {
    const steps = this.discountSteps();
    const fair =
      steps > 0
        ? "Fair prices. Your Trading Post discount applies."
        : "Trades only. No coins in Dustwell.";

    const lines = TRADER_DEALS.map((d) => {
      const pay = discountedShopPay(d.pay, steps);
      const payTxt = formatTradeCost(pay);
      const getTxt = formatTradeGain(d.get);
      const afford = canAfford(GameState.data.inventory, pay) ? "you have it" : "missing items";
      return `· ${d.title}: give ${payTxt}, get ${getTxt} (${afford})`;
    }).join("\n");

    this.body.setText(
      `Fair scales, fair trades.\n${fair}\n\n${lines}`,
    );

    // Phase 0: first two deals here; the rest sit behind "More deals…" so
    // the menu keeps room for Ask about other things and Walk away.
    const opts: MenuOption[] = TRADER_DEALS.slice(0, 2).map((deal) => ({
      label: `› ${deal.title}`,
      run: () => this.showDeal(deal),
    }));
    if (TRADER_DEALS.length > 2) {
      opts.push({
        label: "› More deals…",
        run: () => this.showMoreDeals(),
      });
    }
    opts.push({
      label: "› Ask about other things",
      run: () => this.showTopics(),
    });
    opts.push({
      label: "› Walk away",
      run: () => this.finish(this.lastResult),
      muted: true,
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private showMoreDeals(): void {
    this.body.setText("More to trade.");
    const opts: MenuOption[] = TRADER_DEALS.slice(2).map((deal) => ({
      label: `› ${deal.title}`,
      run: () => this.showDeal(deal),
    }));
    opts.push({ label: "› Back", run: () => this.showHome() });
    opts.push({
      label: "› Walk away",
      run: () => this.finish(this.lastResult),
      muted: true,
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  /** Phase 0: other questions, so the trade menu stays short. */
  private showTopics(): void {
    this.body.setText("Ask me something else.");
    this.setOptions([
      {
        label: "› How's the town?",
        run: () => this.showTownHint(),
      },
      { label: "› Back", run: () => this.showHome() },
      {
        label: "› Walk away",
        run: () => this.finish(this.lastResult),
        muted: true,
      },
    ]);
  }

  private showTownHint(): void {
    GameState.recomputeProsperity({ persist: true });
    this.body.setText(residentTownHint("trader", GameState.prosperityScore()));
    this.setOptions([
      { label: "› Back", run: () => this.showTopics() },
      {
        label: "› Walk away",
        run: () => this.finish(this.lastResult),
        muted: true,
      },
    ]);
  }

  private showDeal(deal: TraderDeal): void {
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
            this.setOptions([
              {
                label: "› Back",
                run: () => this.showHome(),
              },
            ]);
            return;
          }
          this.lastResult = "traded";
          this.body.setText(
            `Trade complete.\n\nGave: ${formatTradeCost(result.paid)}\nGot: ${formatTradeGain(result.gained)}`,
          );
          this.setOptions([
            {
              label: "› Trade again",
              run: () => this.showHome(),
            },
            {
              label: "› Walk away",
              run: () => this.finish("traded"),
              muted: true,
            },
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
            {
              label: "› See other trades",
              run: () => this.showHome(),
            },
            {
              label: "› Walk away",
              run: () => this.finish(this.lastResult),
              muted: true,
            },
          ]);
        },
      });
    }
    opts.push({
      label: "› See other trades",
      run: () => this.showHome(),
    });
    opts.push({
      label: "› Walk away",
      run: () => this.finish(this.lastResult),
      muted: true,
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private setOptions(options: MenuOption[]): void {
    this.clearOptions();
    const rowH = 42;
    const firstY = this.optionsTop - (options.length - 1) * rowH;
    options.forEach((opt, i) => {
      const t = this.optionTexts[i];
      if (!t) return;
      t.setY(firstY + i * rowH);
      t.setText(opt.label);
      t.setVisible(true);
      t.removeAllListeners("pointerdown");
      t.on("pointerdown", () => opt.run());

      if (
        opt.muted ||
        opt.label.includes("Walk away") ||
        opt.label.includes("Not enough materials")
      ) {
        t.setStyle({
          backgroundColor: Theme.bgCss,
          color: Theme.inkMutedCss,
          strokeThickness: 0,
        });
      } else if (opt.emphasize) {
        t.setStyle({
          backgroundColor: Theme.accentCss,
          color: Theme.bgCss,
          strokeThickness: 0,
        });
      } else {
        t.setStyle({
          backgroundColor: Theme.panelRaisedCss,
          color: Theme.ink,
          strokeThickness: 0,
        });
      }
    });
  }

  private clearOptions(): void {
    for (const t of this.optionTexts) {
      t.setVisible(false);
      t.removeAllListeners("pointerdown");
    }
  }

  private finish(result: TraderBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
