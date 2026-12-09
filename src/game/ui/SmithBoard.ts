/**
 * Smith Board (WES-116) — thin D1 wrapper: Craft / Tip / Edge.
 * Craft opens the existing Craft Board; Tip + Edge are soft once-per-period beats.
 * Opens on floating A when the settled smith is present (Day porch or Eve anvil).
 */

import Phaser from "phaser";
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
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

export type SmithBoardResult = "close" | "crafted" | "tipped" | "edged";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

const MAX_CHOICES = 5;

export class SmithBoard {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private onDone: ((result: SmithBoardResult) => void) | null = null;
  private lastResult: SmithBoardResult = "close";
  private craftBoard: CraftBoard;

  private readonly panelW: number;
  private readonly panelH: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly optionsTop: number;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 340);
    this.panelH = Math.min(360, height - 180);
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
      .text(panelX + 14, panelY + 7, "SMITH", {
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

    // Nested Craft Board sits above the smith chrome when Craft is chosen
    this.craftBoard = new CraftBoard(scene);
  }

  isOpen(): boolean {
    return this.open || this.craftBoard.isOpen();
  }

  show(onDone: (result: SmithBoardResult) => void): void {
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
    if (this.craftBoard.isOpen()) this.craftBoard.hide();
  }

  destroy(): void {
    this.craftBoard.destroy();
    this.root.destroy(true);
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
        label: "› Ask about other things",
        run: () => this.showTopics(),
      },
      {
        label: "› Walk away",
        run: () => this.finish(this.lastResult),
        muted: true,
      },
    ];
    this.setOptions(opts.slice(0, MAX_CHOICES));
  }

  /** Phase 0: other questions, so the forge menu stays short. */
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
    this.body.setText(residentTownHint("smith", GameState.prosperityScore()));
    this.setOptions([
      { label: "› Back", run: () => this.showTopics() },
      {
        label: "› Walk away",
        run: () => this.finish(this.lastResult),
        muted: true,
      },
    ]);
  }

  private openCraft(): void {
    // Keep smith session open; nest Craft Board over it
    this.root.setVisible(false);
    this.clearOptions();
    this.craftBoard.show((result) => {
      if (result === "crafted") this.lastResult = "crafted";
      this.root.setVisible(true);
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
          label: "› Walk away",
          run: () => this.finish(this.lastResult),
          muted: true,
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
        label: "› Walk away",
        run: () => this.finish("tipped"),
        muted: true,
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
          label: "› Walk away",
          run: () => this.finish(this.lastResult),
          muted: true,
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
          label: "› Walk away",
          run: () => this.finish(this.lastResult),
          muted: true,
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
                label: "› Walk away",
                run: () => this.finish(this.lastResult),
                muted: true,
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
      label: "› Walk away",
      run: () => this.finish(this.lastResult),
      muted: true,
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
          label: "› Walk away",
          run: () => this.finish(this.lastResult),
          muted: true,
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
        label: "› Walk away",
        run: () => this.finish("edged"),
        muted: true,
      },
    ]);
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
        opt.label.includes("Need ") ||
        opt.label.includes("later")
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

  private finish(result: SmithBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
