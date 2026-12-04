/**
 * D3 — Regular (Rust) talk Board. Same D1 chrome as Mae; never opens Build.
 * Canyon tip uses depth goal text; Wanted is a soft tease only.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";
import { getTownPeriod } from "../systems/townTime";

export type RustDialogueResult = "close";

interface MenuOption {
  label: string;
  run: () => void;
}

const MAX_CHOICES = 4;

export class RustDialogue {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private onDone: ((result: RustDialogueResult) => void) | null = null;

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
      .text(panelX + 14, panelY + 7, "RUST", {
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

  show(onDone: (result: RustDialogueResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.root.setVisible(true);
    GameState.markMetRust();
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
        ? "Rust: Evening's better for stories, but I'll talk. What's on your mind?"
        : "Rust: Pull up a stool. Canyon's been loud — or you just thirsty for news?";

    this.body.setText(body);
    this.setOptions([
      {
        label: "› Heard about the canyon?",
        run: () => this.showCanyon(),
      },
      {
        label: "› Any work around town?",
        run: () => this.showWork(),
      },
      {
        label: "› Who are you?",
        run: () => this.showWho(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("close"),
      },
    ]);
  }

  private showCanyon(): void {
    const tip = GameState.depthGoalText();
    this.body.setText(
      `Rust: Canyon's hungry — listen for the scrap that matters.\n\n${tip}`,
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
        run: () => this.finish("close"),
      },
    ]);
  }

  private showWork(): void {
    this.body.setText(
      "Rust: Wanted board's up by the Cave gate — pin a scrap, haul canyon mats, get paid. Mae builds, I drink; you run the Cave.",
    );
    this.setOptions([
      {
        label: "› Heard about the canyon?",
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
        run: () => this.finish("close"),
      },
    ]);
  }

  private showWho(): void {
    this.body.setText(
      "Rust: Just a Regular — Mae builds, I drink; you haul the scrap.\n\nGot my own roof now. Saloon's for stories — cabin's for sleep.",
    );
    this.setOptions([
      {
        label: "› Heard about the canyon?",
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
        run: () => this.finish("close"),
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

      if (opt.label.includes("Goodbye")) {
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

  private finish(result: RustDialogueResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
