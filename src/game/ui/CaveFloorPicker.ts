/**
 * Cave entry floor picker: lists only the floors the player has reached.
 * Tap a floor to dive from there, or › Back to stay in town.
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";

export class CaveFloorPicker {
  private panel: JrpgPanel;
  private open = false;

  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "CAVE");
  }

  isOpen(): boolean {
    return this.open;
  }

  show(floors: readonly number[], onPick: (floor: number) => void): void {
    this.open = true;
    this.panel.body.setText("Which floor do you want to start on?");
    this.panel.show();
    this.panel.setTiles([
      ...floors.map((f) => ({
        label: `› Floor ${f}`,
        tone: "normal" as const,
        run: () => this.choose(() => onPick(f)),
      })),
      { label: "› Back", tone: "exit", run: () => this.choose(() => {}) },
    ]);
  }

  destroy(): void {
    this.panel.destroy();
  }

  private choose(after: () => void): void {
    this.open = false;
    this.panel.clearTiles();
    this.panel.hide();
    after();
  }
}
