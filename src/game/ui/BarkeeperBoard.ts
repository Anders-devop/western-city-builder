/**
 * Barkeeper Board — buy food/drinks (#71) + immigrant wants › Ask (WES-81).
 * Same D1 Saloon Board chrome as Mae / Rust / Wanted.
 * Opens on floating A when the settled barkeeper is present (Day porch or Eve/Night bar).
 */

import Phaser from "phaser";
import {
  BARKEEPER_OFFERS,
  CONSUMABLES,
  formatTradeCost,
  type BarkeeperOffer,
} from "../data/barkeeperTrade";
import { canAfford, formatMissingMaterials } from "../data/materials";
import { GameState } from "../GameState";
import { residentTownHint } from "../systems/prosperity";
import { PORCH_LANTERN_TAX } from "../systems/residentWants";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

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
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private onDone: ((result: BarkeeperBoardResult) => void) | null = null;
  private lastResult: BarkeeperBoardResult = "close";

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
      .text(panelX + 14, panelY + 7, "BAR", {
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

  show(onDone: (result: BarkeeperBoardResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.root.setVisible(true);
    const finished = GameState.tickBarkeeperWantBuild();
    if (finished) this.lastResult = "rewarded";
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

  private showHome(): void {
    const inv = GameState.data.inventory;
    const bag = GameState.data.consumables;
    const lines = BARKEEPER_OFFERS.map((o) => {
      const have = bag[o.id] ?? 0;
      const price = formatTradeCost(o.cost);
      const afford = canAfford(inv, o.cost) ? "ready" : "short";
      return `· ${CONSUMABLES[o.id].name} — ${price} (${afford}, you have ${have})`;
    }).join("\n");

    this.body.setText(
      `What'll it be?\nFood and drinks cost materials, not coins. A free Sip at the bar is always on the house.\n\n${lines}`,
    );

    const opts: MenuOption[] = [];
    if (GameState.canAskBarkeeperWant()) {
      opts.push({
        label: "› Ask",
        run: () => this.showAsk(),
      });
    }
    for (const offer of BARKEEPER_OFFERS) {
      opts.push({
        label: `› ${offer.title}`,
        run: () => this.showOffer(offer),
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

  /** Phase 0: other questions, so the bar menu stays short. */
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
    this.body.setText(residentTownHint("barkeeper", GameState.prosperityScore()));
    this.setOptions([
      { label: "› Back", run: () => this.showTopics() },
      {
        label: "› Walk away",
        run: () => this.finish(this.lastResult),
        muted: true,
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
          label: "› Walk away",
          run: () => this.finish(this.lastResult),
          muted: true,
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
          label: "› Walk away",
          run: () => this.finish(this.lastResult),
          muted: true,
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
                label: "› Walk away",
                run: () => this.finish("wantAccepted"),
                muted: true,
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
          label: "› Walk away",
          run: () => this.finish("close"),
          muted: true,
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
              label: "› Walk away",
              run: () => this.finish("rewarded"),
              muted: true,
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
            label: "› Walk away",
            run: () => this.finish("rewarded"),
            muted: true,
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
              label: "› Walk away",
              run: () => this.finish("close"),
              muted: true,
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
                    label: "› Walk away",
                    run: () => this.finish("rewarded"),
                    muted: true,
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
                    label: "› Walk away",
                    run: () => this.finish("rewarded"),
                    muted: true,
                  },
                ]);
              },
            },
            {
              label: "› Walk away",
              run: () => this.finish("close"),
              muted: true,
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
              label: "› Walk away",
              run: () => this.finish("bought"),
              muted: true,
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
      label: "› Walk away",
      run: () => this.finish(this.lastResult),
      muted: true,
    });
    this.setOptions(opts);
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

      if (opt.muted || opt.label.includes("Walk away") || opt.label.includes("Not now")) {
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

  private finish(result: BarkeeperBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
