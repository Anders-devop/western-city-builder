/**
 * RPG-style talk with Foreman Mae.
 * She greets first; the player picks what to ask. Answers stay in-character,
 * then the menu comes back so you can ask something else or open the yard.
 *
 * Lure C: "Who might move in?" shows a checklist Board for the barkeeper path.
 */

import Phaser from "phaser";
import type { BuildAdvice } from "../systems/buildAdvisor";
import {
  evaluateLure,
  formatLureBoardBody,
  lureTalkUnlocked,
} from "../systems/lureAdvisor";

export type NpcDialogueResult = "build" | "close";

interface MenuOption {
  label: string;
  /** Run when tapped. May navigate within the dialogue or end it. */
  run: () => void;
}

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
    this.panelW = Math.min(width - 24, 340);
    // Tall enough for lure checklist + up to 5 rows on 390×780
    this.panelH = Math.min(420, height - 200);
    this.cx = width / 2;
    // Sit upper-mid so virtual stick / A stay clear
    this.cy = Math.min(height * 0.38, height - this.panelH / 2 - 100);
    // Options grow upward from the panel bottom (phone-safe)
    this.optionsTop = this.cy + this.panelH / 2 - 48;

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, 0x0a0806, 0.55)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow — don't click through to world */
    });

    const panel = scene.add
      .rectangle(this.cx, this.cy, this.panelW, this.panelH, 0x1a1410, 0.96)
      .setStrokeStyle(2, 0xc4a574, 0.9)
      .setScrollFactor(0)
      .setInteractive();

    const title = scene.add
      .text(this.cx, this.cy - this.panelH / 2 + 18, "Foreman Mae", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "17px",
        color: "#f0d9b5",
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0);

    this.body = scene.add
      .text(this.cx - this.panelW / 2 + 14, this.cy - this.panelH / 2 + 40, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "12px",
        color: "#e8d5b5",
        lineSpacing: 3,
        wordWrap: { width: this.panelW - 28 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.root.add([dim, panel, title, this.body]);

    // Pre-create option slots (max 5) — greeting needs lure choice + yard + goodbye
    for (let i = 0; i < 5; i++) {
      const t = scene.add
        .text(this.cx, this.optionsTop, "", {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#fff8e7",
          backgroundColor: "#3a2e22",
          padding: { x: 12, y: 7 },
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

  /**
   * Open talk: Mae greets, then player chooses a question.
   * onDone fires only when leaving talk (build yard or goodbye).
   */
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

  private showGreeting(): void {
    this.body.setText(
      "Mae: Well look who rode in. Dustwell ain't rebuildin' itself — what do you need?",
    );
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
    // Lure C: unlock after Stash (Campfire stand-in until #14 merges)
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
    const lines = [
      `Mae: ${tip}`,
      forage ? `\n\nMae: ${forage}` : "",
    ];
    this.body.setText(lines.join(""));
    this.setOptions([
      {
        label: "› What should I build next?",
        run: () => this.showSuggestion(),
      },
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

  private showSuggestion(): void {
    const suggest = this.advice?.suggestText ?? "Keep scrapin' mats and we'll figure it.";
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

  /** Lure C checklist Board — one focus recipe + still-short line. */
  private showLureBoard(): void {
    const status = evaluateLure();
    this.body.setText(formatLureBoardBody(status));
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
    const rowH = 42;
    // Stack upward from panel bottom so long Mae body text stays readable
    const firstY = this.optionsTop - (options.length - 1) * rowH;
    options.forEach((opt, i) => {
      const t = this.optionTexts[i];
      if (!t) return;
      t.setY(firstY + i * rowH);
      t.setText(opt.label);
      t.setVisible(true);
      // Fresh handlers each menu (removeAll avoids stacking)
      t.removeAllListeners("pointerdown");
      t.on("pointerdown", () => opt.run());
      // Highlight the yard option a bit greener
      if (opt.label.includes("Build yard")) {
        t.setStyle({ backgroundColor: "#3a5a28", color: "#fff8e7" });
      } else if (opt.label.includes("Never mind") || opt.label.includes("Goodbye")) {
        t.setStyle({ backgroundColor: "#2a2118", color: "#c4a574" });
      } else if (opt.label.includes("Who might move in")) {
        t.setStyle({ backgroundColor: "#4a3a22", color: "#ffe0a0" });
      } else {
        t.setStyle({ backgroundColor: "#3a2e22", color: "#fff8e7" });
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
