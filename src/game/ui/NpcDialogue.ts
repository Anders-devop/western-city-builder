/**
 * RPG-style talk with Foreman Mae.
<<<<<<< HEAD
 * D2: greeting variants for empty town (State A/B) vs campfire built (State C).
=======
 * She greets first; the player picks what to ask. Answers stay in-character,
 * then the menu comes back so you can ask something else or open the yard.
 *
 * D1 Saloon Board chrome: bottom-anchored wood panel, Display nameplate,
 * 44px choice rows with accent/idle strokes.
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)
 */

import Phaser from "phaser";
import { BUILDINGS, effectiveRecipe } from "../data/buildings";
import { canAfford } from "../data/materials";
import type { BuildAdvice } from "../systems/buildAdvisor";
import {
<<<<<<< HEAD
  formatLureBoardBody,
  lureTalkUnlocked,
} from "../systems/lureAdvisor";
import { GameState } from "../GameState";
import { Fonts, Theme } from "./theme";
=======
  BOARD_HEADER_H,
  CONTROLS_CLEAR_BOTTOM,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)

export type NpcDialogueResult = "build" | "close";

interface MenuOption {
  label: string;
  run: () => void;
  /** Soft / muted visual (State A Build before mats). */
  muted?: boolean;
  /** Accent "selected" treatment (State B Build). */
  emphasize?: boolean;
}

interface ChoiceRow {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

const CHOICE_H = 44;
const CHOICE_GAP = 8;
const MAX_CHOICES = 4;

export class NpcDialogue {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private title!: Phaser.GameObjects.Text;
  private choiceRows: ChoiceRow[] = [];
  private open = false;
  private advice: BuildAdvice | null = null;
  private onDone: ((result: NpcDialogueResult) => void) | null = null;

  private readonly panelW: number;
  private readonly panelH: number;
  private readonly panelX: number;
  private readonly panelY: number;
  private readonly optionsTop: number;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
<<<<<<< HEAD
    this.panelW = Math.min(width - 24, 340);
    // Tall enough for lure checklist on 390×780
    this.panelH = Math.min(420, height - 200);
    this.cx = width / 2;
    this.cy = Math.min(height * 0.38, height - this.panelH / 2 - 100);
    this.optionsTop = this.cy + this.panelH / 2 - 48;
=======

    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 366);
    // Header + body band + 4 choice rows + gaps + bottom pad
    const bodyBand = 78;
    const choicesBlock =
      MAX_CHOICES * CHOICE_H + (MAX_CHOICES - 1) * CHOICE_GAP;
    this.panelH = BOARD_HEADER_H + 12 + bodyBand + 10 + choicesBlock + 14;
    this.panelX = (width - this.panelW) / 2;
    // Bottom-anchored; clear stick / A (~96px)
    this.panelY = Math.max(
      SCREEN_MARGIN,
      height - CONTROLS_CLEAR_BOTTOM - this.panelH,
    );
    this.optionsTop =
      this.panelY + BOARD_HEADER_H + 12 + bodyBand + 10;
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, Theme.bg, 0.55)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow */
    });

<<<<<<< HEAD
    const panel = scene.add
      .rectangle(this.cx, this.cy, this.panelW, this.panelH, Theme.panel, 0.96)
      .setStrokeStyle(2, Theme.accent, 0.9)
      .setScrollFactor(0)
      .setInteractive();

    const title = scene.add
      .text(this.cx, this.cy - this.panelH / 2 + 18, "MAE", {
        fontFamily: Fonts.display,
        fontSize: "17px",
=======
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
    // Graphics inside a container inherit container transform; depth is relative
    chrome.setScrollFactor(0);

    // Hit plate so the board eats taps
    const panelHit = scene.add
      .rectangle(
        this.panelX + this.panelW / 2,
        this.panelY + this.panelH / 2,
        this.panelW,
        this.panelH,
        Theme.bg,
        0.001,
      )
      .setInteractive()
      .setScrollFactor(0);

    this.title = scene.add
      .text(this.panelX + 14, this.panelY + 7, "MAE", {
        fontFamily: Fonts.display,
        fontSize: "16px",
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)
        color: Theme.ink,
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.body = scene.add
<<<<<<< HEAD
      .text(this.cx - this.panelW / 2 + 14, this.cy - this.panelH / 2 + 40, "", {
        fontFamily: Fonts.body,
        fontSize: "13px",
        color: Theme.ink,
        lineSpacing: 5,
=======
      .text(this.panelX + 14, this.panelY + BOARD_HEADER_H + 10, "", {
        fontFamily: Fonts.body,
        fontSize: "14px",
        color: Theme.ink,
        lineSpacing: 4,
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)
        wordWrap: { width: this.panelW - 28 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.root.add([dim, chrome, panelHit, this.title, this.body]);

<<<<<<< HEAD
    // Max 5 — greeting needs lure choice + yard + goodbye
    for (let i = 0; i < 5; i++) {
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
=======
    // Pre-create choice rows (max 4) — labels swap per menu
    for (let i = 0; i < MAX_CHOICES; i++) {
      const cy = this.optionsTop + i * (CHOICE_H + CHOICE_GAP) + CHOICE_H / 2;
      const bg = scene.add
        .rectangle(
          this.panelX + this.panelW / 2,
          cy,
          this.panelW - 24,
          CHOICE_H,
          Theme.panelRaised,
          1,
        )
        .setStrokeStyle(1, Theme.inkMuted, 1)
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)
        .setScrollFactor(0)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });

      const label = scene.add
        .text(this.panelX + this.panelW / 2, cy, "", {
          fontFamily: Fonts.body,
          fontSize: "14px",
          color: Theme.ink,
          align: "center",
          wordWrap: { width: this.panelW - 48 },
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setVisible(false);

      this.choiceRows.push({ bg, label });
      this.root.add([bg, label]);
    }
  }

  isOpen(): boolean {
    return this.open;
  }

  show(advice: BuildAdvice, onDone: (result: NpcDialogueResult) => void): void {
    this.advice = advice;
    this.onDone = onDone;
    this.open = true;
    this.root.setVisible(true);
    this.showGreeting();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.advice = null;
    this.clearOptions();
    this.root.setVisible(false);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  private greetingState(): "A" | "B" | "C" {
    if (GameState.hasCampfire()) return "C";
    const inv = GameState.data.inventory;
    const recipe = effectiveRecipe(BUILDINGS.campfire, GameState.hasBenefit("tradeDiscount"));
    const hasMats =
      (inv.wood ?? 0) > 0 || (inv.scrap ?? 0) > 0 || canAfford(inv, recipe);
    return hasMats ? "B" : "A";
  }

  private showGreeting(): void {
<<<<<<< HEAD
    const state = this.greetingState();
    let body: string;
    if (state === "A") {
      body =
        "Mae: Dustwell's just dirt and hope. Grab wood and scrap at the Forest gate, then talk to me — we'll plant a campfire so you've got a place to rest.";
    } else if (state === "B") {
      body =
        "Mae: You've got the makings of a fire. Open the Build yard and plant the Campfire somewhere central — that's our rest spot.";
    } else {
      body =
        "Mae: Well look who rode in. Dustwell ain't rebuildin' itself — what do you need?";
    }

    this.body.setText(body);
    const opts: MenuOption[] = [
=======
    this.body.setText(
      "Well look who rode in. Dustwell ain't rebuildin' itself — what do you need?",
    );
    this.setOptions([
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)
      {
        label: "How do I play?",
        run: () => this.showHowToPlay(),
      },
      {
        label: "What should I build next?",
        run: () => this.showSuggestion(),
      },
    ];
    if (lureTalkUnlocked()) {
      opts.push({
        label: "› Who might move in?",
        run: () => this.showLureBoard(),
      });
    }
    opts.push(
      {
        label: "Open the Build yard",
        run: () => this.finish("build"),
        muted: state === "A",
        emphasize: state === "B",
      },
      {
        label: "Never mind",
        run: () => this.finish("close"),
      },
    );
    this.setOptions(opts);
  }

  private showHowToPlay(): void {
    const tip = this.advice?.howToPlay ?? "";
    const forage = this.advice?.forageNudge;
<<<<<<< HEAD
    const lines = [`Mae: ${tip}`, forage ? `\n\nMae: ${forage}` : ""];
=======
    const lines = [tip, forage ? `\n\n${forage}` : ""];
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)
    this.body.setText(lines.join(""));
    this.setOptions([
      {
        label: "What should I build next?",
        run: () => this.showSuggestion(),
      },
      {
        label: "Open the Build yard",
        run: () => this.finish("build"),
        emphasize: this.greetingState() === "B",
      },
      {
        label: "Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "Goodbye",
        run: () => this.finish("close"),
      },
    ]);
  }

  private showSuggestion(): void {
    const suggest =
      this.advice?.suggestText ?? "Keep scrapin' mats and we'll figure it.";
    const forage = this.advice?.forageNudge;
    const lines = [suggest, forage ? `\n\n${forage}` : ""];
    this.body.setText(lines.join(""));
    const opts: MenuOption[] = [
      {
        label: "How do I play?",
        run: () => this.showHowToPlay(),
      },
    ];
    if (lureTalkUnlocked()) {
      opts.push({
        label: "› Who might move in?",
        run: () => this.showLureBoard(),
      });
    }
    opts.push(
      {
        label: "› Open the Build yard",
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
    this.setOptions(opts);
  }

  /** Lure C checklist — open ops recipes + still-short lines. */
  private showLureBoard(): void {
    this.body.setText(formatLureBoardBody());
    this.setOptions([
      {
        label: "Open the Build yard",
        run: () => this.finish("build"),
      },
      {
        label: "Ask something else",
        run: () => this.showGreeting(),
      },
      {
        label: "Goodbye",
        run: () => this.finish("close"),
      },
    ]);
  }

  private setOptions(options: MenuOption[]): void {
    this.clearOptions();
    const rowH = 40;
    const firstY = this.optionsTop - (options.length - 1) * rowH;
    options.forEach((opt, i) => {
<<<<<<< HEAD
      const t = this.optionTexts[i];
      if (!t) return;
      t.setY(firstY + i * rowH);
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
      } else if (opt.label.includes("Build yard")) {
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
=======
      const row = this.choiceRows[i];
      if (!row) return;
      row.label.setText(opt.label);
      row.bg.setVisible(true);
      row.label.setVisible(true);
      row.bg.removeAllListeners();
      row.bg.on("pointerover", () => this.paintSelection(i, options.length));
      row.bg.on("pointerdown", () => {
        this.paintSelection(i, options.length);
        opt.run();
      });
      // Destructive / dismiss rows stay muted ink; yard CTA uses success fill
      if (opt.label.includes("Build yard")) {
        row.bg.setFillStyle(Theme.success, 1);
        row.label.setColor(Theme.ink);
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)
      } else if (
        opt.label.includes("Never mind") ||
        opt.label.includes("Goodbye")
      ) {
<<<<<<< HEAD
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
=======
        row.bg.setFillStyle(Theme.panelRaised, 1);
        row.label.setColor(Theme.inkMutedCss);
      } else {
        row.bg.setFillStyle(Theme.panelRaised, 1);
        row.label.setColor(Theme.ink);
>>>>>>> 3ed3d89 (Implement D1 Saloon Board visual language)
      }
    });
    this.paintSelection(0, options.length);
  }

  private paintSelection(index: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const row = this.choiceRows[i];
      if (!row) continue;
      if (i === index) {
        row.bg.setStrokeStyle(2, Theme.accent, 1);
      } else {
        row.bg.setStrokeStyle(1, Theme.inkMuted, 1);
      }
    }
  }

  private clearOptions(): void {
    for (const row of this.choiceRows) {
      row.bg.setVisible(false);
      row.label.setVisible(false);
      row.bg.removeAllListeners();
    }
  }

  private finish(result: NpcDialogueResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
