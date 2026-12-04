/**
 * RPG-style talk with Foreman Mae.
 * D2: greeting variants for empty town (State A/B) vs campfire built (State C).
 *
 * D1 Saloon Board chrome: wood panel + Display nameplate; keeps lure board,
 * emphasize/muted states, and up to 5 choice rows.
 */

import Phaser from "phaser";
import { BUILDINGS, effectiveRecipe } from "../data/buildings";
import { canAfford } from "../data/materials";
import type { BuildAdvice } from "../systems/buildAdvisor";
import {
  formatLureBoardBody,
  lureTalkUnlocked,
} from "../systems/lureAdvisor";
import { GameState } from "../GameState";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

export type NpcDialogueResult = "build" | "close";

interface MenuOption {
  label: string;
  run: () => void;
  /** Soft / muted visual (State A Build before mats). */
  muted?: boolean;
  /** Accent "selected" treatment (State B Build). */
  emphasize?: boolean;
}

/** Greeting needs lure + yard + goodbye — keep at least 5 slots. */
const MAX_CHOICES = 5;

export class NpcDialogue {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private advice: BuildAdvice | null = null;
  private onDone: ((result: NpcDialogueResult) => void) | null = null;

  private readonly panelW: number;
  private readonly panelH: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly optionsTop: number;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 340);
    // Tall enough for lure checklist on 390×780
    this.panelH = Math.min(420, height - 200);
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

    // Hit plate so the board eats taps (Graphics alone is not interactive)
    const panelHit = scene.add
      .rectangle(this.cx, this.cy, this.panelW, this.panelH, Theme.bg, 0.001)
      .setInteractive()
      .setScrollFactor(0);

    const title = scene.add
      .text(panelX + 14, panelY + 7, "MAE", {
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
    const state = this.greetingState();
    let body: string;
    if (state === "A") {
      body =
        "Mae: Dustwell's just dirt and hope. Grab wood and scrap at the Forest gate, then talk to me — we'll plant a campfire so you've got a place to rest.";
    } else if (state === "B") {
      body =
        "Mae: You've got the makings of a fire. Open the Build yard and plant the Campfire somewhere central — sleep there to heal and skip to Day, Evening, or Night.";
    } else {
      body =
        "Mae: Well look who rode in. Dustwell ain't rebuildin' itself — what do you need?";
    }

    this.body.setText(body);
    const opts: MenuOption[] = [
      {
        label: "› How do I play?",
        run: () => this.showHowToPlay(),
      },
      {
        label: "› What should I build next?",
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
        label: "› Open the Build yard",
        run: () => this.finish("build"),
        muted: state === "A",
        emphasize: state === "B",
      },
      {
        label: "› Never mind",
        run: () => this.finish("close"),
      },
    );
    this.setOptions(opts);
  }

  private showHowToPlay(): void {
    const tip = this.advice?.howToPlay ?? "";
    const forage = this.advice?.forageNudge;
    const lines = [`Mae: ${tip}`, forage ? `\n\nMae: ${forage}` : ""];
    this.body.setText(lines.join(""));
    this.setOptions([
      {
        label: "› What should I build next?",
        run: () => this.showSuggestion(),
      },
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
    ]);
  }

  private showSuggestion(): void {
    const suggest =
      this.advice?.suggestText ?? "Keep scrapin' mats and we'll figure it.";
    const forage = this.advice?.forageNudge;
    const lines = [`Mae: ${suggest}`, forage ? `\n\nMae: ${forage}` : ""];
    this.body.setText(lines.join(""));
    const opts: MenuOption[] = [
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
        label: "› Open the Build yard",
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
    ]);
  }

  private setOptions(options: MenuOption[]): void {
    this.clearOptions();
    const rowH = 40;
    const firstY = this.optionsTop - (options.length - 1) * rowH;
    options.forEach((opt, i) => {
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
      } else if (
        opt.label.includes("Never mind") ||
        opt.label.includes("Goodbye")
      ) {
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
    this.hide();
    cb?.(result);
  }
}
