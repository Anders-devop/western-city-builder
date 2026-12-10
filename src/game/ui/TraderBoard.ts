/**
 * Trader Board (WES-98) — buy (and one sell) soft mats at the Trading Post.
 * Same D1 Board chrome as Mae / Barkeeper / Wanted.
 * Home is short talk; "Shop" opens an icon grid like the Craft board.
 * Opens on floating A when the settled trader is present (Day porch or Eve counter).
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
import { canAfford, MATERIAL_ICON } from "../data/materials";
import {
  TRADER_DEALS,
  discountedShopPay,
  formatTradeGain,
  type TraderDeal,
} from "../data/traderShop";
import { GameState } from "../GameState";
import { residentTownHint } from "../systems/prosperity";
import { IconTileGrid } from "./IconTileGrid";

export type TraderBoardResult = "close" | "traded";

/** First material with a positive amount, for the tile icon. */
function firstMaterial(
  amounts: Partial<Record<keyof typeof MATERIAL_ICON, number>>,
): keyof typeof MATERIAL_ICON | null {
  const key = (Object.keys(amounts) as (keyof typeof MATERIAL_ICON)[]).find(
    (k) => (amounts[k] ?? 0) > 0,
  );
  return key ?? null;
}

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

export class TraderBoard {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private grid: IconTileGrid;
  private open = false;
  private onDone: ((result: TraderBoardResult) => void) | null = null;
  private lastResult: TraderBoardResult = "close";

  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "TRADER");
    this.body = this.panel.body;
    this.grid = new IconTileGrid(scene, this.panel, TRADER_DEALS.length);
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
    this.grid.hide();
    this.panel.hide();
  }

  destroy(): void {
    this.panel.destroy();
  }

  private discountSteps(): number {
    return GameState.tradeDiscountSteps();
  }

  private showHome(): void {
    this.grid.hide();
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
    const steps = this.discountSteps();
    this.grid.render(
      TRADER_DEALS.map((deal) => {
        const pay = discountedShopPay(deal.pay, steps);
        const payKey = firstMaterial(pay);
        const getKey = firstMaterial(deal.get);
        const payAmt = payKey ? (pay[payKey] ?? 0) : 0;
        const getAmt = getKey ? (deal.get[getKey] ?? 0) : 0;
        return {
          iconKey: MATERIAL_ICON[getKey ?? "wood"],
          caption: `×${payAmt} → ×${getAmt}`,
          trade: {
            payIconKey: MATERIAL_ICON[payKey ?? "wood"],
            getIconKey: MATERIAL_ICON[getKey ?? "wood"],
          },
          muted: !canAfford(GameState.data.inventory, pay),
          onTap: () => this.showDeal(deal),
        };
      }),
    );
  }

  private showTownHint(): void {
    GameState.recomputeProsperity({ persist: true });
    this.grid.hide();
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
    this.grid.hide();
    const pay = discountedShopPay(deal.pay, this.discountSteps());
    const getTxt = formatTradeGain(deal.get);
    const afford = canAfford(GameState.data.inventory, pay);

    this.body.setText(
      `${deal.title}\n\n${deal.blurb}\n\nYou get: ${getTxt}\n\n${
        afford ? "You have what it takes." : "You don't have the materials for this one."
      }`,
    );

    const opts: MenuOption[] = [];
    if (afford) {
      opts.push({
        label: deal.kind === "sell" ? "› Sell" : "› Trade",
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
            `Trade complete.\n\nYou got: ${formatTradeGain(result.gained)}`,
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
          this.body.setText("You don't have the materials for this one.");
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
