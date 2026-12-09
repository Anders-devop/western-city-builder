/**
 * Trader Board (WES-98) — buy (and one sell) soft mats at the Trading Post.
 * Same D1 Board chrome as Mae / Barkeeper / Wanted.
 * Opens on floating A when the settled trader is present (Day porch or Eve counter).
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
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

export type TraderBoardResult = "close" | "traded";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

const MAX_CHOICES = 5;

export class TraderBoard {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private open = false;
  private onDone: ((result: TraderBoardResult) => void) | null = null;
  private lastResult: TraderBoardResult = "close";


  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "TRADER");
    this.body = this.panel.body;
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
    this.panel.hide();
  }

  destroy(): void {
    this.panel.destroy();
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
    // the menu keeps room for More… and Goodbye.
    const opts: MenuOption[] = TRADER_DEALS.slice(0, 2).map((deal) => ({
      label: `› ${deal.title}`,
      run: () => this.showDeal(deal),
    }));
    if (TRADER_DEALS.length > 2) {
      opts.push({
        label: "› More…",
        run: () => this.showMoreDeals(),
      });
    }
    opts.push({
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private showMoreDeals(): void {
    this.body.setText("What else do you need?");
    const opts: MenuOption[] = TRADER_DEALS.slice(2).map((deal) => ({
      label: `› ${deal.title}`,
      run: () => this.showDeal(deal),
    }));
    opts.push({
      label: "› How's the town?",
      run: () => this.showTownHint(),
    });
    opts.push({ label: "› Back", run: () => this.showHome() });
    opts.push({
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private showTownHint(): void {
    GameState.recomputeProsperity({ persist: true });
    this.body.setText(residentTownHint("trader", GameState.prosperityScore()));
    this.setOptions([
      { label: "› Back", run: () => this.showMoreDeals() },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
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
              label: "› Goodbye",
              run: () => this.finish("traded"),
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
              label: "› Goodbye",
              run: () => this.finish(this.lastResult),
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
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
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
