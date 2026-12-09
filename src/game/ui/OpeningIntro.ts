/**
 * Opening caravan intro: tap › Next to read on, › Skip to go straight to the town.
 * Uses the same JRPG bottom window as the other talk menus.
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
import { OPENING_INTRO_LINES } from "../data/openingIntro";

export class OpeningIntro {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private open = false;
  private index = 0;
  private onDone: (() => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "ARRIVAL");
    this.body = this.panel.body;
  }

  isOpen(): boolean {
    return this.open;
  }

  show(onDone: () => void): void {
    this.onDone = onDone;
    this.open = true;
    this.index = 0;
    this.panel.show();
    this.renderLine();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.panel.clearTiles();
    this.panel.hide();
  }

  destroy(): void {
    this.panel.destroy();
  }

  private renderLine(): void {
    const line = OPENING_INTRO_LINES[this.index];
    if (!line) {
      this.finish();
      return;
    }
    const prefix = line.speaker === "Mae" ? "Mae: " : "";
    this.body.setText(`${prefix}${line.text}`);
    const last = this.index === OPENING_INTRO_LINES.length - 1;
    this.panel.setTiles([
      {
        label: last ? "› Begin" : "› Next",
        tone: "emphasize",
        run: () => this.next(),
      },
      {
        label: "› Skip",
        tone: "exit",
        run: () => this.finish(),
      },
    ]);
  }

  private next(): void {
    this.index += 1;
    this.renderLine();
  }

  private finish(): void {
    const cb = this.onDone;
    this.hide();
    cb?.();
  }
}
