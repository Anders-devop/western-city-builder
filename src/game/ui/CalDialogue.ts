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
import { residentTownHint } from "../systems/prosperity";
import { JrpgPanel, type JrpgTile, type TileTone } from "./jrpgPanel";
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

const MAX_CHOICES = 6;

export class CalDialogue {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private open = false;
  private onDone: ((result: CalDialogueResult) => void) | null = null;
  private lastResult: CalDialogueResult = "close";


  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "CAL");
    this.body = this.panel.body;
  }


  isOpen(): boolean {
    return this.open;
  }

  show(onDone: (result: CalDialogueResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.panel.show();
    GameState.markMetCal();
    this.showGreeting();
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

  private showTownHint(): void {
    GameState.recomputeProsperity({ persist: true });
    this.body.setText(residentTownHint("cal", GameState.prosperityScore()));
    this.setOptions([
      {
        label: "› Back",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  /** Phase 0: one door to the other questions, so the talk menu stays short. */
  private showTopics(): void {
    this.body.setText("What do you want to hear about?");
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
        label: "› How's the town?",
        run: () => this.showTownHint(),
      },
      {
        label: "› Who are you?",
        run: () => this.showWho(),
      },
      {
        label: "› Back",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private showGreeting(): void {
    const period = getTownPeriod();
    const body =
      period === "day"
        ? "Nice day for the porch. Got a minute?"
        : "Pull up a seat. Cave gossip is cheaper than a drink.";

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
    opts.push({
      label: "› Ask about other things",
      run: () => this.showTopics(),
    });
    opts.push({
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  /** Thin porch stock — 2 buys + 1 sell; once-per-period soft cap. */
  private showTradeHome(): void {
    if (!GameState.canSoftTradeWith("cal")) {
      this.body.setText("I need my own cabin before I can trade with you.");
      this.setOptions([
        {
          label: "› Back",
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
        "We've already traded this time of day. Try me later.",
      );
      this.setOptions([
        {
          label: "› Back",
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
      `I'll trade herbs, scrap metal and hide. Small deals, fair prices.\n\n${lines}`,
    );

    const opts: MenuOption[] = deals.map((deal) => ({
      label: `› ${deal.title}`,
      run: () => this.showTradeDeal(deal),
    }));
    opts.push({
      label: "› Back",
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
              label: "› Back",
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
      label: "› Back",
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
        "The well's close enough. Thank you.",
      );
      const more = GameState.nextTableWant(tableWantsFor("cal"));
      this.setOptions([
        ...(more
          ? [
              {
                label: more.menuLabel ?? "› Another favor?",
                run: () => this.showTableWant(more),
              },
            ]
          : []),
        {
          label: "› Back",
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
        "Porch life is thirsty work. Build a well near my cabin and this place will feel like home.",
      );
      this.setOptions([
        {
          label: "› Accept",
          run: () => {
            const result = GameState.acceptCalWant();
            if (result === "busy") {
              this.body.setText(
                "The town is busy with another request. Try again once that one is done.",
              );
              this.setOptions([
                {
                  label: "› Back",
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
              "Good. Build the well near my porch. The area will glow in the Build menu when it's close enough.",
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
        "The well's right where I wanted it. Thank you.",
      );
      this.setOptions([
        {
          label: "› That's done",
          run: () => {
            const toast = GameState.completeCalWant();
            this.body.setText(`${toast}`);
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
        ? `I still need a well near my cabin.\n\n${shortage}\n\n${nudge}`
        : `I still need a well near my cabin.\n\n${shortage}`,
    );
    this.setOptions([
      {
        label: "› Back",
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
      `Different story than Rust's, same dark Cave.\n\n${tip}`,
    );
    this.setOptions([
      {
        label: "› Back",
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
      "There's a job board by the Cave gate. Take a job, bring back materials, get paid. I drink, you run the Cave.",
    );
    this.setOptions([
      {
        label: "› Back",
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
      "Just another regular customer. Mae builds, Rust drinks, I listen.\n\nI've got my own cabin now. The Saloon's for stories, the cabin's for sleep.",
    );
    this.setOptions([
      {
        label: "› Back",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private setOptions(options: MenuOption[]): void {
    const tiles: JrpgTile[] = options.map((opt) => ({
      label: opt.label,
      tone: this.toTone(opt),
      run: opt.run,
    }));
    this.panel.setTiles(tiles);
  }

  private clearOptions(): void {
    this.panel.clearTiles();
  }

  private toTone(opt: MenuOption): TileTone {
    if (opt.muted) return "muted";
    if (opt.emphasize) return "emphasize";
    if (
      opt.label.includes("Goodbye") ||
      opt.label.includes("Not now") ||
      opt.label.includes("Not enough materials")
    ) {
      return "exit";
    }
    return "normal";
  }

  private finish(result: CalDialogueResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
