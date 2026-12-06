/**
 * RPG-style talk with Foreman Mae.
 * D2: greeting variants for empty town (State A/B) vs campfire built (State C).
 *
 * D1 Saloon Board chrome: wood panel + Display nameplate; keeps lure board,
 * emphasize/muted states, and up to 5 choice rows.
 *
 * Lure checklist paginates one specialist per page so Barkeeper + Smith +
 * Trader + Rust fit the 390×780 body without overflowing Board chrome.
 */

import Phaser from "phaser";
import { BUILDINGS, effectiveRecipe, type BuildingId } from "../data/buildings";
import { canAfford } from "../data/materials";
import type { BuildAdvice } from "../systems/buildAdvisor";
import {
  formatLureBoardPage,
  lureTalkUnlocked,
} from "../systems/lureAdvisor";
import {
  formatUpgradeBoardPage,
  upgradeTalkUnlocked,
} from "../systems/upgradeAdvisor";
import {
  demolishConfirmBody,
  demolishTalkUnlocked,
  listDemolishCandidates,
} from "../systems/demolishAdvisor";
import { GameState } from "../GameState";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

export type NpcDialogueResult = "build" | "close" | "upgrade" | "demolish";

interface MenuOption {
  label: string;
  run: () => void;
  /** Soft / muted visual (State A Build before mats). */
  muted?: boolean;
  /** Accent "selected" treatment (State B Build). */
  emphasize?: boolean;
}

/** Player tile when Mae talk opened — sorts Tear-down by nearby. */
export interface MaeTalkContext {
  playerGx?: number;
  playerGy?: number;
}

/** Greeting needs lure + yard + goodbye — keep at least 5 slots. */
const MAX_CHOICES = 5;

function isExitChoice(label: string): boolean {
  return label.includes("Goodbye") || label.includes("Never mind");
}

function isAskElseChoice(label: string): boolean {
  return label.includes("Ask something else");
}

/**
 * Cap Board choices at MAX_CHOICES without dropping the exit row.
 * Prefer shedding Ask-else → lure → how-to before Build / town report /
 * improve so Goodbye / Never mind stays one tap away.
 */
function capChoices(options: MenuOption[]): MenuOption[] {
  if (options.length <= MAX_CHOICES) return options;

  const exit = options.find((o) => isExitChoice(o.label));
  const rest = options.filter((o) => !isExitChoice(o.label));

  const shedFirst = (pred: (label: string) => boolean): void => {
    if (rest.length < MAX_CHOICES) return;
    const idx = rest.findIndex((o) => pred(o.label));
    if (idx >= 0) rest.splice(idx, 1);
  };

  shedFirst((l) => isAskElseChoice(l));
  shedFirst((l) => l.includes("Who might move in"));
  shedFirst((l) => l.includes("How do I play"));
  // Prefer Tear-down over Improve when the Board is full (demolish slice).
  shedFirst((l) => l.includes("Upgrade a building"));
  shedFirst((l) => l.includes("Tear a building down"));

  const kept = rest.slice(0, exit ? MAX_CHOICES - 1 : MAX_CHOICES);
  return exit ? [...kept, exit] : kept;
}
/** Vertical spacing between choice rows. */
const OPTION_ROW_H = 40;
/** Half-height pad so clipped body never sits under a choice background. */
const BODY_OPTION_GAP = 28;

export class NpcDialogue {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private bodyMaskGfx: Phaser.GameObjects.Graphics | null = null;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private advice: BuildAdvice | null = null;
  private onDone: ((result: NpcDialogueResult) => void) | null = null;
  /** Active lure checklist page (one specialist). */
  private lurePageIndex = 0;
  /** Active Tier-2 upgrade checklist page (one ops building). */
  private upgradePageIndex = 0;
  /** Optional player tile for nearby Tear-down sorting. */
  private talkCtx: MaeTalkContext = {};
  /** Outdoor toast after a successful demolish (TownScene flashes). */
  private pendingDemolishToast: string | null = null;
  /** Footprint already cleared — any Board exit must soft-reload Town. */
  private demolishNeedsReload = false;

  private readonly panelW: number;
  private readonly panelH: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly optionsTop: number;
  private readonly panelX: number;
  private readonly panelY: number;
  private readonly bodyTop: number;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 340);
    // Tall enough for one lure checklist (wrapped mat lines) on 390×780
    this.panelH = Math.min(460, height - 160);
    this.cx = width / 2;
    this.cy = Math.min(height * 0.38, height - this.panelH / 2 - 100);
    this.optionsTop = this.cy + this.panelH / 2 - 48;
    this.panelX = this.cx - this.panelW / 2;
    this.panelY = this.cy - this.panelH / 2;
    this.bodyTop = this.panelY + BOARD_HEADER_H + 10;

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, Theme.bg, 0.55)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow */
    });

    const chrome = drawBoardChrome(scene, {
      x: this.panelX,
      y: this.panelY,
      width: this.panelW,
      height: this.panelH,
      depth: 0,
      scrollFactor: 0,
      headerHeight: BOARD_HEADER_H,
      alpha: 0.96,
    });
    chrome.setScrollFactor(0);

    // Hit plate so the board eats taps (Graphics alone is not interactive)
    const panelHit = scene.add
      .rectangle(this.cx, this.cy, this.panelW, this.panelH, Theme.bg, 0.001)
      .setInteractive()
      .setScrollFactor(0);

    const title = scene.add
      .text(this.panelX + 14, this.panelY + 7, "MAE", {
        fontFamily: Fonts.display,
        fontSize: "16px",
        color: Theme.ink,
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.body = scene.add
      .text(this.panelX + 14, this.bodyTop, "", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        lineSpacing: 5,
        wordWrap: { width: this.panelW - 28 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    // Clip body so long text never paints over choices / chrome nails
    this.bodyMaskGfx = scene.make.graphics({ x: 0, y: 0 });
    this.bodyMaskGfx.setScrollFactor(0);
    this.applyBodyClip(MAX_CHOICES);
    this.body.setMask(this.bodyMaskGfx.createGeometryMask());

    this.root.add([dim, chrome, panelHit, title, this.body]);

    // Max 5 — greeting needs lure choice + yard + goodbye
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

  /** Geometry mask height tracks how many choice rows are about to show. */
  private applyBodyClip(optionCount: number): void {
    if (!this.bodyMaskGfx) return;
    const rows = Math.max(1, Math.min(optionCount, MAX_CHOICES));
    const firstOptY = this.optionsTop - (rows - 1) * OPTION_ROW_H;
    const clipBottom = firstOptY - BODY_OPTION_GAP;
    const clipH = Math.max(40, clipBottom - this.bodyTop);
    this.bodyMaskGfx.clear();
    this.bodyMaskGfx.fillStyle(0xffffff, 1);
    this.bodyMaskGfx.fillRect(
      this.panelX + 8,
      this.bodyTop,
      this.panelW - 16,
      clipH,
    );
  }

  isOpen(): boolean {
    return this.open;
  }

  show(
    advice: BuildAdvice,
    onDone: (result: NpcDialogueResult) => void,
    ctx: MaeTalkContext = {},
  ): void {
    this.advice = advice;
    this.onDone = onDone;
    this.talkCtx = ctx;
    this.pendingDemolishToast = null;
    this.demolishNeedsReload = false;
    this.open = true;
    this.lurePageIndex = 0;
    this.root.setVisible(true);
    this.upgradePageIndex = 0;
    this.showGreeting();
  }

  /** Toast line from the last demolish (cleared on read). */
  consumeDemolishToast(): string | null {
    const t = this.pendingDemolishToast;
    this.pendingDemolishToast = null;
    return t;
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.advice = null;
    this.talkCtx = {};
    this.clearOptions();
    this.root.setVisible(false);
  }

  destroy(): void {
    this.body.clearMask(true);
    this.bodyMaskGfx?.destroy();
    this.bodyMaskGfx = null;
    this.root.destroy(true);
  }

  private greetingState(): "A" | "B" | "C" {
    if (GameState.hasCampfire()) return "C";
    const inv = GameState.data.inventory;
    const steps = GameState.tradeDiscountSteps();
    const recipe = effectiveRecipe(
      BUILDINGS.campfire,
      steps > 0,
      steps || 1,
    );
    const hasMats =
      (inv.wood ?? 0) > 0 || (inv.scrap ?? 0) > 0 || canAfford(inv, recipe);
    return hasMats ? "B" : "A";
  }

  private showGreeting(): void {
    const state = this.greetingState();
    let body: string;
    if (state === "A") {
      body =
        "Mae: Dustwell is just dirt and hope right now. Gather wood and scrap metal at the Forest gate, then come back and talk to me. We'll build a campfire so you have somewhere to rest.";
    } else if (state === "B") {
      body =
        "Mae: You've got enough materials for a campfire. Open the Build menu and place it somewhere central. Sleeping there heals you and lets you skip ahead to morning, evening or night.";
    } else {
      body =
        "Mae: Well, look who rode in. Dustwell won't rebuild itself. What do you need?";
    }

    this.body.setText(body);
    // Cap at 5 rows: when Improve is unlocked, How-to lives on suggestion page.
    // WES-87 town report is first-class (player-pulled; never overnight summary).
    const opts: MenuOption[] = [];
    const canImprove = upgradeTalkUnlocked();
    if (!canImprove) {
      opts.push({
        label: "› How do I play?",
        run: () => this.showHowToPlay(),
      });
    }
    opts.push({
      label: "› How is the town doing?",
      run: () => this.showTownReport(),
    });
    opts.push({
      label: "› What should I build next?",
      run: () => this.showSuggestion(),
    });
    if (lureTalkUnlocked()) {
      opts.push({
        label: "› Who might move in?",
        run: () => this.showLureBoard(),
      });
    }
    if (canImprove) {
      opts.push({
        label: "› Upgrade a building",
        run: () => this.showUpgradeBoard(),
      });
    }
    if (demolishTalkUnlocked()) {
      opts.push({
        label: "› Tear a building down",
        run: () => this.showDemolishList(),
      });
    }
    opts.push(
      {
        label: "› Open the Build menu",
        run: () => this.finish("build"),
        muted: state === "A",
        emphasize: state === "B",
      },
      {
        label: "› Never mind",
        run: () => this.finish("close"),
      },
    );
    this.setOptions(capChoices(opts));
  }

  /**
   * Demolish list — up to 4 finished landmarks (nearby first).
   * Campfire never appears; mid-build sites stay off this Board.
   */
  private showDemolishList(): void {
    const gx =
      typeof this.talkCtx.playerGx === "number" ? this.talkCtx.playerGx : null;
    const gy =
      typeof this.talkCtx.playerGy === "number" ? this.talkCtx.playerGy : null;
    const candidates = listDemolishCandidates(gx, gy, 4);

    if (candidates.length === 0) {
      this.body.setText(
        "Mae: There's nothing finished to tear down yet. Build something first.",
      );
      this.setOptions([
        {
          label: "› Ask something else",
          run: () => this.showGreeting(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish("close"),
        },
      ]);
      return;
    }

    this.body.setText(
      "Mae: Which building should come down? You get back about half of its materials. The campfire can't be torn down.",
    );
    const opts: MenuOption[] = candidates.map((c) => ({
      label: `› ${c.label}`,
      muted: c.blocked,
      run: () => {
        if (c.blocked) {
          this.body.setText(
            `Mae: ${c.blockReason ?? "We can't tear that down right now."}`,
          );
          this.setOptions([
            {
              label: "› Pick another",
              run: () => this.showDemolishList(),
            },
            {
              label: "› Ask something else",
              run: () => this.showGreeting(),
            },
            {
              label: "› Never mind",
              run: () => this.finish("close"),
            },
          ]);
          return;
        }
        this.showDemolishConfirm(c.placement.id, c.buildingId);
      },
    }));
    opts.push({
      label: "› Ask something else",
      run: () => this.showGreeting(),
    });
    opts.push({
      label: "› Never mind",
      run: () => this.finish("close"),
    });
    this.setOptions(capChoices(opts));
  }

  private showDemolishConfirm(placementId: number, buildingId: BuildingId): void {
    this.body.setText(demolishConfirmBody(buildingId));
    this.setOptions([
      {
        label: "› Tear down",
        emphasize: true,
        run: () => this.runDemolish(placementId),
      },
      {
        label: "› Pick another",
        run: () => this.showDemolishList(),
      },
      {
        label: "› Never mind",
        run: () => this.finish("close"),
      },
    ]);
  }

  private runDemolish(placementId: number): void {
    const result = GameState.demolishBuilding(placementId);
    if (!result.ok) {
      this.body.setText(`Mae: ${result.error ?? "We can't tear that down."}`);
      this.setOptions([
        {
          label: "› Pick another",
          run: () => this.showDemolishList(),
        },
        {
          label: "› Ask something else",
          run: () => this.showGreeting(),
        },
        {
          label: "› Goodbye",
          run: () => this.finish("close"),
        },
      ]);
      return;
    }

    this.pendingDemolishToast = result.toast;
    this.demolishNeedsReload = true;
    const lines = [
      result.toast ? `Mae: ${result.toast}` : "Mae: Done. It's down.",
      result.prosperityDropLine ? `\n\n${result.prosperityDropLine}` : "",
    ];
    this.body.setText(lines.join(""));
    this.setOptions([
      {
        label: "› How is the town doing?",
        run: () => this.showTownReportAfterDemolish(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("demolish"),
      },
    ]);
  }

  /** Town report after teardown — exit still soft-reloads sprites. */
  private showTownReportAfterDemolish(): void {
    GameState.recomputeProsperity({ persist: true });
    this.body.setText(GameState.maeTownReportText());
    this.setOptions([
      {
        label: "› Goodbye",
        run: () => this.finish("demolish"),
      },
    ]);
  }

  /** WES-87 — soft prosperity Board (never a sleep / overnight report). */
  private showTownReport(): void {
    GameState.recomputeProsperity({ persist: true });
    this.body.setText(GameState.maeTownReportText());
    this.setOptions([
      {
        label: "› What should I build next?",
        run: () => this.showSuggestion(),
      },
      {
        label: "› Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("close"),
      },
    ]);
  }

  private showHowToPlay(): void {
    const tip = this.advice?.howToPlay ?? "";
    const forage = this.advice?.forageNudge;
    const craftWant = GameState.craftWantNailNudge();
    const lines = [
      `Mae: ${tip}`,
      forage ? `\n\nMae: ${forage}` : "",
      craftWant ? `\n\nMae: ${craftWant}` : "",
    ];
    this.body.setText(lines.join(""));
    this.setOptions([
      {
        label: "› What should I build next?",
        run: () => this.showSuggestion(),
      },
      {
        label: "› Open the Build menu",
        run: () => this.finish("build"),
        emphasize: this.greetingState() === "B",
      },
      {
        label: "› Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("close"),
      },
    ]);
  }

  private showSuggestion(): void {
    const suggest =
      this.advice?.suggestText ?? "Keep gathering materials and we'll figure something out.";
    const forage = this.advice?.forageNudge;
    const craftWant = GameState.craftWantNailNudge();
    const lines = [
      `Mae: ${suggest}`,
      forage ? `\n\nMae: ${forage}` : "",
      craftWant ? `\n\nMae: ${craftWant}` : "",
    ];
    this.body.setText(lines.join(""));
    const opts: MenuOption[] = [
      {
        label: "› How is the town doing?",
        run: () => this.showTownReport(),
      },
      {
        label: "› How do I play?",
        run: () => this.showHowToPlay(),
      },
    ];
    if (lureTalkUnlocked()) {
      opts.push({
        label: "› Who might move in?",
        run: () => this.showLureBoard(),
      });
    }
    if (upgradeTalkUnlocked()) {
      opts.push({
        label: "› Upgrade a building",
        run: () => this.showUpgradeBoard(),
      });
    }
    opts.push(
      {
        label: "› Open the Build menu",
        run: () => this.finish("build"),
        emphasize: this.greetingState() === "B",
      },
      {
        label: "› Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("close"),
      },
    );
    this.setOptions(capChoices(opts));
  }

  /**
   * Lure C checklist — one specialist page.
   * Circular "Next — Name" only (no Prev) so 4 choice rows leave room for
   * Barkeeper's longer checklist on 390×780.
   */
  private showLureBoard(pageIndex = this.lurePageIndex): void {
    const page = formatLureBoardPage(pageIndex);
    this.lurePageIndex = page.pageIndex;
    this.body.setText(page.text);

    const opts: MenuOption[] = [];
    if (page.pageCount > 1 && page.nextName) {
      opts.push({
        label: `› Next: ${page.nextName}`,
        run: () => this.showLureBoard(page.pageIndex + 1),
      });
    }
    opts.push(
      {
        label: "› Open the Build menu",
        run: () => this.finish("build"),
      },
      {
        label: "› Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("close"),
      },
    );
    this.setOptions(opts);
  }

  /**
   * A2 Tier-2 improve — one ops building per page (same Board chrome as lure).
   * Ready pages offer "Hand over the mats" so spend is never automatic.
   */
  private showUpgradeBoard(pageIndex = this.upgradePageIndex): void {
    const page = formatUpgradeBoardPage(pageIndex);
    this.upgradePageIndex = page.pageIndex;
    this.body.setText(page.text);

    const opts: MenuOption[] = [];
    if (page.ready) {
      const recipe = GameState.unlockedUpgrades()[page.pageIndex];
      if (recipe) {
        opts.push({
          label: "› Hand over the materials",
          emphasize: true,
          run: () => {
            const err = GameState.beginUpgradeConstruction(recipe);
            if (err) {
              this.body.setText(`Mae: ${err}`);
              this.setOptions([
                {
                  label: "› Back to the upgrade list",
                  run: () => this.showUpgradeBoard(page.pageIndex),
                },
                {
                  label: "› Ask something else",
                  run: () => this.showGreeting(),
                },
                {
                  label: "› Goodbye",
                  run: () => this.finish("close"),
                },
              ]);
              return;
            }
            // Town reloads so scaffold + worker appear; toast via raisingToast.
            this.finish("upgrade");
          },
        });
      }
    }
    if (page.pageCount > 1 && page.nextName) {
      opts.push({
        label: `› Next: ${page.nextName}`,
        run: () => this.showUpgradeBoard(page.pageIndex + 1),
      });
    }
    opts.push(
      {
        label: "› Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("close"),
      },
    );
    this.setOptions(capChoices(opts));
  }

  private setOptions(options: MenuOption[]): void {
    this.clearOptions();
    this.applyBodyClip(options.length);
    const firstY = this.optionsTop - (options.length - 1) * OPTION_ROW_H;
    options.forEach((opt, i) => {
      const t = this.optionTexts[i];
      if (!t) return;
      t.setY(firstY + i * OPTION_ROW_H);
      t.setText(opt.label);
      t.setVisible(true);
      t.removeAllListeners("pointerdown");
      t.on("pointerdown", () => opt.run());

      if (opt.emphasize) {
        // State B: accent stroke "selected" idle on Build
        t.setStyle({
          backgroundColor: Theme.successCss,
          color: Theme.ink,
          stroke: Theme.accentCss,
          strokeThickness: 2,
        });
      } else if (opt.muted) {
        t.setStyle({
          backgroundColor: Theme.panelCss,
          color: Theme.inkMutedCss,
          strokeThickness: 0,
        });
      } else if (opt.label.includes("Build menu")) {
        t.setStyle({
          backgroundColor: Theme.successCss,
          color: Theme.ink,
          strokeThickness: 0,
        });
      } else if (opt.label.includes("Who might move in")) {
        t.setStyle({
          backgroundColor: Theme.panelRaisedCss,
          color: Theme.accentCss,
          strokeThickness: 0,
        });
      } else if (isExitChoice(opt.label)) {
        t.setStyle({
          backgroundColor: Theme.bgCss,
          color: Theme.inkMutedCss,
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

  private finish(result: NpcDialogueResult): void {
    const cb = this.onDone;
    const needsReload = this.demolishNeedsReload;
    const out: NpcDialogueResult =
      needsReload && result !== "build" ? "demolish" : result;
    this.hide();
    cb?.(out);
  }
}
