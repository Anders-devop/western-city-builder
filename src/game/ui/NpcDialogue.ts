/**
 * RPG-style talk with Foreman Mae.
 * She greets first; the player picks what to ask. Answers stay in-character,
 * then the menu comes back so you can ask something else or open the yard.
 *
 * Lure B: › Who might move in? → checklist Board + one "still short" line.
 */

import Phaser from "phaser";
import type { BuildAdvice } from "../systems/buildAdvisor";
import {
  focusLure,
  formatChecklistBody,
  lureChoiceAvailable,
  nextFocusIndex,
  type LureFocus,
} from "../systems/lureAdvisor";

export type NpcDialogueResult = "build" | "close";

interface MenuOption {
  label: string;
  /** Run when tapped. May navigate within the dialogue or end it. */
  run: () => void;
}

export class NpcDialogue {
  private root: Phaser.GameObjects.Container;
  private panel!: Phaser.GameObjects.Rectangle;
  private title!: Phaser.GameObjects.Text;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private advice: BuildAdvice | null = null;
  private onDone: ((result: NpcDialogueResult) => void) | null = null;
  private lureIndex = 0;
  private lureFocus: LureFocus | null = null;

  private readonly panelW: number;
  private readonly cx: number;
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const { width, height } = scene.scale;
    const depth = 1100;
    this.panelW = Math.min(width - 24, 340);
    this.cx = width / 2;

    this.root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.root.setVisible(false);

    const dim = scene.add
      .rectangle(width / 2, height / 2, width, height, 0x0a0806, 0.55)
      .setInteractive()
      .setScrollFactor(0);
    dim.on("pointerdown", () => {
      /* swallow — don't click through to world */
    });

    // Sized dynamically in layoutPanel() so 5 choices + checklist fit on 390×780
    this.panel = scene.add
      .rectangle(this.cx, height * 0.4, this.panelW, 420, 0x1a1410, 0.96)
      .setStrokeStyle(2, 0xc4a574, 0.9)
      .setScrollFactor(0)
      .setInteractive();

    this.title = scene.add
      .text(this.cx, 0, "Foreman Mae", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "17px",
        color: "#f0d9b5",
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0);

    this.body = scene.add
      .text(0, 0, "", {
        fontFamily: "Trebuchet MS, sans-serif",
        fontSize: "13px",
        color: "#e8d5b5",
        lineSpacing: 3,
        wordWrap: { width: this.panelW - 28 },
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.root.add([dim, this.panel, this.title, this.body]);

    for (let i = 0; i < 5; i++) {
      const t = scene.add
        .text(this.cx, 0, "", {
          fontFamily: "Trebuchet MS, sans-serif",
          fontSize: "13px",
          color: "#fff8e7",
          backgroundColor: "#3a2e22",
          padding: { x: 12, y: 9 },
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
    this.lureIndex = 0;
    this.root.setVisible(true);
    this.showGreeting();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.advice = null;
    this.lureFocus = null;
    this.clearOptions();
    this.root.setVisible(false);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  /**
   * Body sits in the top of the Board; choices stack from the bottom so long
   * lure checklists never hide under the first option row.
   */
  private layoutPanel(optionCount: number, bodyText: string): void {
    const { height } = this.scene.scale;
    const rowH = 44;
    const pad = 14;
    const titleH = 30;
    const footerClear = 110; // stick / A button band

    this.body.setText(bodyText);
    const bodyH = Math.min(220, Math.max(72, this.body.height + 8));
    const optionsH = optionCount * rowH;
    const panelH = Math.min(
      height - footerClear - 24,
      titleH + bodyH + optionsH + pad * 3,
    );

    // Anchor panel so bottom clears the virtual stick
    const panelBottom = height - footerClear;
    const panelTop = panelBottom - panelH;
    const cy = panelTop + panelH / 2;

    this.panel.setPosition(this.cx, cy);
    this.panel.setSize(this.panelW, panelH);
    this.title.setPosition(this.cx, panelTop + 18);
    this.body.setPosition(this.cx - this.panelW / 2 + 14, panelTop + titleH + 8);

    const optionsTop = panelBottom - optionsH - 8;
    this.optionTexts.forEach((t, i) => {
      t.setPosition(this.cx, optionsTop + i * rowH + rowH / 2);
    });
  }

  private showGreeting(): void {
    const body =
      "Mae: Well look who rode in. Dustwell ain't rebuildin' itself — what do you need?";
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
    if (lureChoiceAvailable()) {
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
    this.layoutPanel(opts.length, body);
    this.setOptions(opts);
  }

  private showHowToPlay(): void {
    const tip = this.advice?.howToPlay ?? "";
    const forage = this.advice?.forageNudge;
    const body = [`Mae: ${tip}`, forage ? `\n\nMae: ${forage}` : ""].join("");
    const opts: MenuOption[] = [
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
    ];
    this.layoutPanel(opts.length, body);
    this.setOptions(opts);
  }

  private showSuggestion(): void {
    const suggest =
      this.advice?.suggestText ?? "Keep scrapin' mats and we'll figure it.";
    const forage = this.advice?.forageNudge;
    const body = [`Mae: ${suggest}`, forage ? `\n\nMae: ${forage}` : ""].join("");
    const opts: MenuOption[] = [
      {
        label: "› How do I play?",
        run: () => this.showHowToPlay(),
      },
    ];
    if (lureChoiceAvailable()) {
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
    this.layoutPanel(opts.length, body);
    this.setOptions(opts);
  }

  private showLureBoard(): void {
    this.lureFocus = focusLure(this.lureIndex);
    if (!this.lureFocus) {
      const body =
        "Mae: Nobody's sniffing around yet — stake a lot and raise Stash + Well first.";
      const opts: MenuOption[] = [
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
      ];
      this.layoutPanel(opts.length, body);
      this.setOptions(opts);
      return;
    }

    const body = formatChecklistBody(this.lureFocus);
    const opts: MenuOption[] = [
      {
        label: "› Next neighbor",
        run: () => {
          this.lureIndex = nextFocusIndex(this.lureIndex);
          this.showLureBoard();
        },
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
    ];
    this.layoutPanel(opts.length, body);
    this.setOptions(opts);
  }

  private setOptions(options: MenuOption[]): void {
    this.clearOptions();
    options.forEach((opt, i) => {
      const t = this.optionTexts[i];
      if (!t) return;
      t.setText(opt.label);
      t.setVisible(true);
      t.removeAllListeners("pointerdown");
      t.on("pointerdown", () => opt.run());
      if (opt.label.includes("Build yard")) {
        t.setStyle({ backgroundColor: "#3a5a28", color: "#fff8e7" });
      } else if (
        opt.label.includes("Never mind") ||
        opt.label.includes("Goodbye")
      ) {
        t.setStyle({ backgroundColor: "#2a2118", color: "#c4a574" });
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
