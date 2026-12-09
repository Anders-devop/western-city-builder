/**
 * Smith Board (WES-116) — thin D1 wrapper: Craft / Tip / Edge.
 * Craft opens the existing Craft Board; Tip + Edge are soft once-per-period beats.
 * Opens on floating A when the settled smith is present (Day porch or Eve anvil).
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
import { formatMissingMaterials } from "../data/materials";
import { GameState } from "../GameState";
import { residentTownHint } from "../systems/prosperity";
import {
  canSmithEdgeThisPeriod,
  canSmithTipThisPeriod,
  smithEdgeQuotes,
  trySmithEdge,
  trySmithTip,
  type SmithEdgePay,
} from "../systems/smithConsult";
import { CraftBoard } from "./CraftBoard";

export type SmithBoardResult = "close" | "crafted" | "tipped" | "edged";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

const MAX_CHOICES = 5;

export class SmithBoard {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private open = false;
  private onDone: ((result: SmithBoardResult) => void) | null = null;
  private lastResult: SmithBoardResult = "close";
  private craftBoard: CraftBoard;


  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "SMITH");
    this.body = this.panel.body;
    this.craftBoard = new CraftBoard(scene);
  }

  isOpen(): boolean {
    return this.open || this.craftBoard.isOpen();
  }

  show(onDone: (result: SmithBoardResult) => void): void {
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
    if (this.craftBoard.isOpen()) this.craftBoard.hide();
  }

  destroy(): void {
    this.craftBoard.destroy();
    this.panel.destroy();
  }

  private showHome(): void {
    const tipReady = canSmithTipThisPeriod();
    const edgeReady = canSmithEdgeThisPeriod();
    const tipLine = tipReady ? "Tip: available" : "Tip: used";
    const edgeLine = edgeReady ? "Sharpen: available" : "Sharpen: used";

    this.body.setText(
      `The forge is hot.\nI can craft tools, or give you a tip or sharpen your gear.\n\n· ${tipLine}\n· ${edgeLine}`,
    );

    const opts: MenuOption[] = [
      {
        label: "› Craft",
        run: () => this.openCraft(),
      },
      {
        label: tipReady ? "› Tip" : "› Tip (not available yet)",
        muted: !tipReady,
        run: () => this.showTip(),
      },
      {
        label: edgeReady ? "› Edge" : "› Sharpen (not available yet)",
        muted: !edgeReady,
        run: () => this.showEdge(),
      },
      {
        label: "› More…",
        run: () => this.showTopics(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ];
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  /** Phase 0: other questions, so the forge menu stays short. */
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
    this.body.setText(residentTownHint("smith", GameState.prosperityScore()));
    this.setOptions([
      { label: "› Back", run: () => this.showTopics() },
      {
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
      },
    ]);
  }

  private openCraft(): void {
    // Keep smith session open; nest Craft Board over it
    this.panel.hide();
    this.clearOptions();
    this.craftBoard.show((result) => {
      if (result === "crafted") this.lastResult = "crafted";
      this.panel.show();
      this.showHome();
    });
  }

  private showTip(): void {
    const result = trySmithTip();
    if (!result.ok) {
      this.body.setText(result.toast);
      this.setOptions([
        {
          label: "› Back",
          run: () => this.showHome(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }
    this.lastResult = "tipped";
    this.body.setText(`Tip\n\n${result.tip}`);
    this.setOptions([
      {
        label: "› Back",
        run: () => this.showHome(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("tipped"),
      },
    ]);
  }

  private showEdge(): void {
    if (!canSmithEdgeThisPeriod()) {
      this.body.setText("Already sharpened this time of day.");
      this.setOptions([
        {
          label: "› Back",
          run: () => this.showHome(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }

    const { hp, maxHp } = GameState.data;
    if (hp >= maxHp) {
      // Full HP: toast only — no stamp (Edge still available after damage)
      const result = trySmithEdge("ore");
      this.body.setText(`${result.toast}\n\nNothing to sharpen right now.`);
      this.setOptions([
        {
          label: "› Back",
          run: () => this.showHome(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }

    const quotes = smithEdgeQuotes();
    const anyAfford = quotes.some((q) => q.afford);
    this.body.setText(
      `Sharpen\n\nRestores 5 HP, once per time of day.\nCost: 1 Ore or 2 Scrap metal.\n\nHP ${hp}/${maxHp}${
        anyAfford ? "" : "\n\nYou don't have the materials."
      }`,
    );

    const opts: MenuOption[] = [];
    for (const q of quotes) {
      if (q.afford) {
        opts.push({
          label: `› Pay ${q.label}`,
          emphasize: true,
          run: () => this.applyEdge(q.pay),
        });
      } else {
        opts.push({
          label: `› Need ${q.label}`,
          muted: true,
          run: () => {
            this.body.setText(
              `You still need:\n\n${formatMissingMaterials(GameState.data.inventory, q.cost)}`,
            );
            this.setOptions([
              {
                label: "› Back",
                run: () => this.showEdge(),
              },
              {
                label: "› Goodbye",
                run: () => this.finish(this.lastResult),
              },
            ]);
          },
        });
      }
    }
    opts.push({
      label: "› Back",
      run: () => this.showHome(),
    });
    opts.push({
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  private applyEdge(pay: SmithEdgePay): void {
    const result = trySmithEdge(pay);
    if (!result.ok) {
      this.body.setText(result.toast);
      this.setOptions([
        {
          label: "› Back",
          run: () => this.showHome(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish(this.lastResult),
        },
      ]);
      return;
    }
    this.lastResult = "edged";
    this.body.setText(
      `${result.toast}\n\nHP ${result.hp}/${result.maxHp}`,
    );
    this.setOptions([
      {
        label: "› Back",
        run: () => this.showHome(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("edged"),
      },
    ]);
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

  private finish(result: SmithBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
