/**
 * Story beat cutscene: a short JRPG bottom window, one line at a time.
 * Tap the window to read on; the small skip icon (top-right) leaves the rest.
 * Same look as OpeningIntro.
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
import type { StoryBeatScene } from "../data/storyBeatScenes";

export class StoryBeatPanel {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private open = false;
  private index = 0;
  private beat: StoryBeatScene | null = null;
  private onDone: (() => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "STORY");
    this.body = this.panel.body;
  }

  isOpen(): boolean {
    return this.open;
  }

  show(beat: StoryBeatScene, onDone: () => void): void {
    this.beat = beat;
    this.onDone = onDone;
    this.open = true;
    this.index = 0;
    this.panel.show();
    this.renderLine();
  }

  destroy(): void {
    this.panel.destroy();
  }

  private renderLine(): void {
    const lines = this.beat?.lines ?? [];
    const line = lines[this.index];
    if (line === undefined) {
      this.finish();
      return;
    }
    this.body.setText(line);
    // Tap anywhere on the window reads on; only the small icon button skips.
    this.panel.setAdvance(() => this.next());
    this.panel.setSkip(() => this.finish());
    this.panel.setTiles([]);
  }

  private next(): void {
    this.index += 1;
    this.renderLine();
  }

  private finish(): void {
    const cb = this.onDone;
    this.open = false;
    this.beat = null;
    this.onDone = null;
    this.panel.clearTiles();
    this.panel.hide();
    cb?.();
  }
}
