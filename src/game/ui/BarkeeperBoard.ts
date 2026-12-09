/**
 * Barkeeper Board — buy food/drinks (#71) + immigrant wants › Ask (WES-81).
 * Same D1 Saloon Board chrome as Mae / Rust / Wanted.
 * Opens on floating A when the settled barkeeper is present (Day porch or Eve/Night bar).
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
import {
  BARKEEPER_OFFERS,
  CONSUMABLES,
  consumableIconKey,
  formatTradeCost,
  type BarkeeperOffer,
} from "../data/barkeeperTrade";
import { canAfford, formatMissingMaterials } from "../data/materials";
import { IconTileGrid } from "./IconTileGrid";
import { GameState } from "../GameState";
import { residentTownHint } from "../systems/prosperity";
import { PORCH_LANTERN_TAX } from "../systems/residentWants";

export type BarkeeperBoardResult =
  | "close"
  | "bought"
  | "rewarded"
  | "wantAccepted";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

const MAX_CHOICES = 5;

export class BarkeeperBoard {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private grid: IconTileGrid;
  private open = false;
  private onDone: ((result: BarkeeperBoardResult) => void) | null = null;
  private lastResult: BarkeeperBoardResult = "close";


  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "BARKEEPER");
    this.body = this.panel.body;
    this.grid = new IconTileGrid(scene, this.panel, BARKEEPER_OFFERS.length);
  }

  isOpen(): boolean {
    return this.open;
  }

  show(onDone: (result: BarkeeperBoardResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.panel.show();
    const finished = GameState.tickBarkeeperWantBuild();
    if (finished) this.lastResult = "rewarded";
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

  private showHome(): void {
    this.grid.hide();
    this.body.setText("What'll it be?\nA free Sip at the bar is always on the house.");
    const opts: MenuOption[] = [
      {
        label: "› Shop",
        emphasize: true,
        run: () => this.showShop(),
      },
    ];
    if (GameState.canAskBarkeeperWant()) {
      opts.push({
        label: "› Ask",
        run: () => this.showAsk(),
      });
    }
    opts.push({
      label: "› More…",
      run: () => this.showTopics(),
    });
    opts.push({
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  /** Food and drink as an icon grid; tap one to see its price. */
  private showShop(): void {
    this.body.setText("Food and drinks cost materials, not coins.\nTap one to see the price.");
    this.setOptions([
      { label: "› Back", run: () => this.showHome() },
      { label: "› Goodbye", run: () => this.finish(this.lastResult) },
    ]);
    this.grid.render(
      BARKEEPER_OFFERS.map((offer) => ({
        iconKey: consumableIconKey(offer.id),
        caption: CONSUMABLES[offer.id].name,
        muted: !canAfford(GameState.data.inventory, offer.cost),
        onTap: () => this.showOffer(offer),
      })),
    );
  }

  /** Phase 0: other questions, so the bar menu stays short. */
  private showTopics(): void {
    this.body.setText("What else do you need?");
    this.setOptions([
      {
        label: "› How's the town?",
        run: () => this.showTownHint(),
      },
      { label: "› Back", run: () => this.showHome() },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private showTownHint(): void {
    GameState.recomputeProsperity({ persist: true });
    this.body.setText(residentTownHint("barkeeper", GameState.prosperityScore()));
    this.setOptions([
      { label: "› Back", run: () => this.showTopics() },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private showAsk(): void {
    const status = GameState.barkeeperWantStatus();

    if (status === "satisfied") {
      this.body.setText(
        "The porch is done. The lantern makes evenings nicer. Thank you.",
      );
      this.setOptions([
        {
          label: "› Back to the bar",
          run: () => this.showHome(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }

    if (status === "building") {
      this.body.setText(
        "Hold on, I'm hanging the porch lantern now.",
      );
      this.setOptions([
        {
          label: "› Goodbye",
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }

    if (status === "idle") {
      this.body.setText(
        "I'd like a well near the Saloon. Build one nearby and I'll hang a lantern on the porch.",
      );
      this.setOptions([
        {
          label: "› Accept",
          emphasize: true,
          run: () => {
            GameState.acceptBarkeeperWant();
            this.body.setText(
              "Thanks. Build the well within two tiles of the Saloon.",
            );
            this.setOptions([
              {
                label: "› Back to the bar",
                run: () => this.finish("wantAccepted"),
              },
              {
                label: "› Goodbye",
                run: () => this.finish("wantAccepted"),
              },
            ]);
          },
        },
        {
          label: "› Not now",
          run: () => this.showHome(),
          muted: true,
        },
      ]);
      return;
    }

    // active
    if (!GameState.isBarkeeperWantLayoutMet()) {
      const shortage =
        GameState.barkeeperWantShortageText() || "The well is too far away.";
      const nudge = GameState.craftWantNailNudge();
      this.body.setText(
        nudge
          ? `You still need:\n\n${shortage}\n\n${nudge}`
          : `You still need:\n\n${shortage}`,
      );
      this.setOptions([
        {
          label: "› Back to the bar",
          run: () => this.showHome(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish("close"),
        },
      ]);
      return;
    }

    const canNail = GameState.canUseNailKitOnBarkeeperWant();
    this.body.setText(
      canNail
        ? "The well is in the right place. Your nail kit will let me hang the porch lantern right away, or I can do it myself if you give me materials."
        : "The well is in the right place. I can hang the porch lantern if you leave me the materials.",
    );
    const opts: MenuOption[] = [];
    if (canNail) {
      opts.push({
        label: "› Use nail kit",
        emphasize: true,
        run: () => {
          const msg = GameState.completeBarkeeperWantWithNailKit();
          this.lastResult = "rewarded";
          this.body.setText(`${msg}.`);
          this.setOptions([
            {
              label: "› Goodbye",
              run: () => this.finish("rewarded"),
            },
          ]);
        },
      });
    }
    opts.push({
      label: "› That's done",
      emphasize: !canNail,
      run: () => {
        const msg = GameState.completeBarkeeperWantPathA();
        this.lastResult = "rewarded";
        this.body.setText(`${msg}.`);
        this.setOptions([
          {
            label: "› Goodbye",
            run: () => this.finish("rewarded"),
          },
        ]);
      },
    });
    if (GameState.canAffordBarkeeperLanternTax()) {
      opts.push({
        label: "› Leave the materials",
        run: () => {
          const msg = GameState.startBarkeeperWantPathB();
          this.body.setText(`${msg}`);
          this.setOptions([
            {
              label: "› Goodbye",
              run: () => this.finish("close"),
            },
          ]);
        },
      });
    } else {
      opts.push({
        label: "› Leave the materials",
        run: () => {
          this.body.setText(
            `The well is fine, but I still need scrap for the lantern.\n\n${formatMissingMaterials(GameState.data.inventory, PORCH_LANTERN_TAX)}`,
          );
          const shortOpts: MenuOption[] = [];
          if (GameState.canUseNailKitOnBarkeeperWant()) {
            shortOpts.push({
              label: "› Use nail kit",
              emphasize: true,
              run: () => {
                const msg = GameState.completeBarkeeperWantWithNailKit();
                this.lastResult = "rewarded";
                this.body.setText(`${msg}.`);
                this.setOptions([
                  {
                    label: "› Goodbye",
                    run: () => this.finish("rewarded"),
                  },
                ]);
              },
            });
          }
          shortOpts.push(
            {
              label: "› That's done",
              emphasize: !GameState.canUseNailKitOnBarkeeperWant(),
              run: () => {
                const msg = GameState.completeBarkeeperWantPathA();
                this.lastResult = "rewarded";
                this.body.setText(`${msg}.`);
                this.setOptions([
                  {
                    label: "› Goodbye",
                    run: () => this.finish("rewarded"),
                  },
                ]);
              },
            },
            {
              label: "› Goodbye",
              run: () => this.finish("close"),
            },
          );
          this.setOptions(shortOpts.slice(0, MAX_CHOICES));
        },
      });
    }
    opts.push({
      label: "› Back to the bar",
      run: () => this.showHome(),
      muted: true,
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private showOffer(offer: BarkeeperOffer): void {
    this.grid.hide();
    const price = formatTradeCost(offer.cost);
    const heal = CONSUMABLES[offer.id].heal;
    const afford = canAfford(GameState.data.inventory, offer.cost);
    this.body.setText(
      `${offer.title}\n\n${offer.blurb}\n\nCost: ${price}\nHeals ${heal} HP when used\n\n${
        afford ? "You have the materials." : "You don't have the materials for this one."
      }`,
    );

    const opts: MenuOption[] = [];
    if (afford) {
      opts.push({
        label: `› Pay ${price}`,
        emphasize: true,
        run: () => {
          const result = GameState.buyBarkeeperGoods(offer.id);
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
          this.lastResult = "bought";
          this.body.setText(
            `Purchased.\n\n+1 ${CONSUMABLES[offer.id].name} added to your pack.\nOpen your pack and tap it to heal ${heal} HP.`,
          );
          this.setOptions([
            {
              label: "› Buy another",
              run: () => this.showHome(),
            },
            {
              label: "› Goodbye",
              run: () => this.finish("bought"),
            },
          ]);
        },
      });
    }
    opts.push({
      label: "› See other items",
      run: () => this.showHome(),
    });
    opts.push({
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts);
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

  private finish(result: BarkeeperBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
