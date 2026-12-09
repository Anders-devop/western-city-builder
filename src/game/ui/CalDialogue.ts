/**
 * WES-100 / multi-want — second Regular (Cal) talk Board.
 * Same D1 chrome as Rust/Mae; never opens Build.
 * Soft layout Ask: Well near Cal cabin (Neighbors deepen).
 * Citizen life: settled › Trade soft mat swap (thin stock, once per period).
 */

import Phaser from "phaser";
import { canAfford, formatMissingMaterials } from "../data/materials";
import {
  formatSoftTradeCost,
  formatSoftTradeGain,
  type RegularSoftDeal,
} from "../data/regularSoftTrade";
import { GameState } from "../GameState";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";
import { getTownPeriod } from "../systems/townTime";
import { tableWantsFor, type WantDef } from "../data/wants";

export type CalDialogueResult =
  | "close"
  | "wantAccepted"
  | "rewarded"
  | "traded";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

const MAX_CHOICES = 5;

export class CalDialogue {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private onDone: ((result: CalDialogueResult) => void) | null = null;
  private lastResult: CalDialogueResult = "close";

  private readonly panelW: number;
  private readonly panelH: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly optionsTop: number;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 340);
    this.panelH = Math.min(360, height - 220);
    this.cx = width / 2;
    this.cy = Math.min(height * 0.36, height - this.panelH / 2 - 100);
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
      .text(panelX + 14, panelY + 7, "CAL", {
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

  show(onDone: (result: CalDialogueResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.root.setVisible(true);
    GameState.markMetCal();
    this.showGreeting();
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

  private showGreeting(): void {
    const period = getTownPeriod();
    const body =
      period === "day"
        ? "Cal: Nice day for the porch. Got a minute?"
        : "Cal: Pull up a seat. Cave gossip is cheaper than a drink.";

    this.body.setText(body);
    const canAsk = GameState.canAskCalWant();
    const canTrade = GameState.canSoftTradeWith("cal");
    const opts: MenuOption[] = [];
    if (canAsk) {
      opts.push({
        label: "› Ask",
        run: () => this.showWantAsk(),
      });
    }
    if (canTrade) {
      opts.push({
        label: "› Trade",
        run: () => this.showTradeHome(),
      });
    }
    opts.push(
      {
        label: "› Heard anything about the Cave?",
        run: () => this.showCanyon(),
      },
      {
        label: "› Any work around town?",
        run: () => this.showWork(),
      },
    );
    // Keep ≤5 choices: drop Who when Ask + Trade both claim slots.
    if (!canAsk || !canTrade) {
      opts.push({
        label: "› Who are you?",
        run: () => this.showWho(),
      });
    }
    opts.push({
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  /** Thin porch stock — 2 buys + 1 sell; once-per-period soft cap. */
  private showTradeHome(): void {
    if (!GameState.canSoftTradeWith("cal")) {
      this.body.setText("Cal: I need my own cabin before I can trade with you.");
      this.setOptions([
        {
          label: "› Ask something else",
          run: () => this.showGreeting(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }

    if (!GameState.canSoftTradeThisPeriod("cal")) {
      this.body.setText(
        "Cal: We've already traded this time of day. Try me later.",
      );
      this.setOptions([
        {
          label: "› Ask something else",
          run: () => this.showGreeting(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }

    const deals = GameState.softTradeDeals("cal");
    const lines = deals
      .map((d) => {
        const payTxt = formatSoftTradeCost(d.pay);
        const getTxt = formatSoftTradeGain(d.get);
        const afford = canAfford(GameState.data.inventory, d.pay)
          ? "you have it"
          : "missing items";
        return `· ${d.title}: give ${payTxt}, get ${getTxt} (${afford})`;
      })
      .join("\n");

    this.body.setText(
      `Cal: I'll trade herbs, scrap metal and hide. Small deals, fair prices.\n\n${lines}`,
    );

    const opts: MenuOption[] = deals.map((deal) => ({
      label: `› ${deal.title}`,
      run: () => this.showTradeDeal(deal),
    }));
    opts.push({
      label: "› Ask something else",
      run: () => this.showGreeting(),
      muted: true,
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private showTradeDeal(deal: RegularSoftDeal): void {
    const payTxt = formatSoftTradeCost(deal.pay);
    const getTxt = formatSoftTradeGain(deal.get);
    const afford = canAfford(GameState.data.inventory, deal.pay);

    this.body.setText(
      `${deal.title}\n\n${deal.blurb}\n\nPay: ${payTxt}\nGet: ${getTxt}\n\n${
        afford ? "You have the materials." : "You don't have the materials for this one."
      }`,
    );

    const opts: MenuOption[] = [];
    if (afford) {
      opts.push({
        label:
          deal.kind === "sell" ? `› Sell for ${getTxt}` : `› Pay ${payTxt}`,
        emphasize: true,
        run: () => {
          const result = GameState.tradeWithRegular(deal.id);
          if (!result.ok) {
            this.body.setText(result.message);
            this.setOptions([
              {
                label: "› Back",
                run: () => this.showTradeHome(),
              },
            ]);
            return;
          }
          this.lastResult = "traded";
          this.body.setText(
            `Trade complete.\n\nGave: ${formatSoftTradeCost(result.paid)}\nGot: ${formatSoftTradeGain(result.gained)}`,
          );
          this.setOptions([
            {
              label: "› Ask something else",
              run: () => this.showGreeting(),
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
            `You still need:\n\n${formatMissingMaterials(GameState.data.inventory, deal.pay)}`,
          );
          this.setOptions([
            {
              label: "› See other trades",
              run: () => this.showTradeHome(),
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
      run: () => this.showTradeHome(),
    });
    opts.push({
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  /** Table-driven extra want (data/wants.ts). Offered once the first want is done. */
  private showTableWant(def: WantDef): void {
    const st = GameState.tableWantState(def.id);
    const back: MenuOption = {
      label: "› Ask something else",
      run: () => this.showGreeting(),
    };
    const bye: MenuOption = {
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    };
    if (st.status === "satisfied" && st.rewarded) {
      this.body.setText(def.done);
      this.setOptions([back, bye]);
      return;
    }
    if (st.status === "idle") {
      this.body.setText(def.ask);
      this.setOptions([
        {
          label: "› Accept",
          run: () => {
            if (GameState.acceptTableWant(def.id) === "busy") {
              this.body.setText(
                "Come back after you've finished one of the favors you already took on.",
              );
              this.setOptions([bye]);
              return;
            }
            this.body.setText(def.accepted);
            this.setOptions([
              { label: "› Goodbye", run: () => this.finish("wantAccepted") },
            ]);
          },
        },
        { label: "› Not now", run: () => this.showGreeting() },
      ]);
      return;
    }
    if (GameState.isTableWantMet(def)) {
      this.body.setText(def.ready);
      this.setOptions([
        {
          label: "› That's done",
          run: () => {
            const toast = GameState.completeTableWant(def.id);
            this.body.setText(toast);
            this.setOptions([
              { label: "› Goodbye", run: () => this.finish("rewarded") },
            ]);
          },
        },
        bye,
      ]);
      return;
    }
    this.body.setText(`${def.waiting}\n\n${GameState.tableWantShortage(def)}`);
    this.setOptions([back, bye]);
  }

  /** Soft layout want — Well near Cal cabin (cap 2 active). */
  private showWantAsk(): void {
    const want = GameState.calWant();
    if (want.status === "satisfied" && want.rewarded) {
      this.body.setText(
        "Cal: The well's close enough. Thank you.",
      );
      const more = tableWantsFor("cal").find((d) =>
        GameState.canAskTableWant(d),
      );
      this.setOptions([
        ...(more
          ? [
              {
                label: more.menuLabel ?? "› Anything else?",
                run: () => this.showTableWant(more),
              },
            ]
          : []),
        {
          label: "› Ask something else",
          run: () => this.showGreeting(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }
    if (want.status === "idle") {
      this.body.setText(
        "Cal: Porch life is thirsty work. Build a well near my cabin and this place will feel like home.",
      );
      this.setOptions([
        {
          label: "› Accept",
          run: () => {
            const result = GameState.acceptCalWant();
            if (result === "busy") {
              this.body.setText(
                "Cal: The town is busy with another request. Try again once that one is done.",
              );
              this.setOptions([
                {
                  label: "› Ask something else",
                  run: () => this.showGreeting(),
                },
                {
                  label: "› Goodbye",
                  run: () => this.finish(this.lastResult),
                },
              ]);
              return;
            }
            if (result !== "accepted") {
              this.showGreeting();
              return;
            }
            this.body.setText(
              "Cal: Good. Build the well near my porch. The area will glow in the Build menu when it's close enough.",
            );
            this.setOptions([
              {
                label: "› Goodbye",
                run: () => this.finish("wantAccepted"),
              },
            ]);
          },
        },
        {
          label: "› Not now",
          run: () => this.showGreeting(),
        },
      ]);
      return;
    }
    // active
    if (GameState.isCalWantLayoutMet()) {
      this.body.setText(
        "Cal: The well's right where I wanted it. Thank you.",
      );
      this.setOptions([
        {
          label: "› That's done",
          run: () => {
            const toast = GameState.completeCalWant();
            this.body.setText(`Cal: ${toast}`);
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
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }
    const shortage =
      GameState.calWantShortageText() || "The well is too far from the cabin.";
    const nudge = GameState.craftWantNailNudge();
    this.body.setText(
      nudge
        ? `Cal: I still need a well near my cabin.\n\n${shortage}\n\n${nudge}`
        : `Cal: I still need a well near my cabin.\n\n${shortage}`,
    );
    this.setOptions([
      {
        label: "› Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private showCanyon(): void {
    const tip = GameState.depthGoalText();
    this.body.setText(
      `Cal: Different story than Rust's, same dark Cave.\n\n${tip}`,
    );
    this.setOptions([
      {
        label: "› Any work around town?",
        run: () => this.showWork(),
      },
      {
        label: "› Who are you?",
        run: () => this.showWho(),
      },
      {
        label: "› Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private showWork(): void {
    this.body.setText(
      "Cal: There's a job board by the Cave gate. Take a job, bring back materials, get paid. I drink, you run the Cave.",
    );
    this.setOptions([
      {
        label: "› Heard anything about the Cave?",
        run: () => this.showCanyon(),
      },
      {
        label: "› Who are you?",
        run: () => this.showWho(),
      },
      {
        label: "› Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private showWho(): void {
    this.body.setText(
      "Cal: Just another regular customer. Mae builds, Rust drinks, I listen.\n\nI've got my own cabin now. The Saloon's for stories, the cabin's for sleep.",
    );
    this.setOptions([
      {
        label: "› Heard anything about the Cave?",
        run: () => this.showCanyon(),
      },
      {
        label: "› Any work around town?",
        run: () => this.showWork(),
      },
      {
        label: "› Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private setOptions(options: MenuOption[]): void {
    this.clearOptions();
    const rowH = 44;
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
        opt.label.includes("Goodbye") ||
        opt.label.includes("Not now") ||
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

  private finish(result: CalDialogueResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
