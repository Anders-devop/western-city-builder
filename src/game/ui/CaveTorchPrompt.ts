/**
 * Cave gate torch prompt. Stepping into the Cave without a light is a pitch
 * black dive, so the gate asks first and lets the player make a torch from
 * their pack on the spot (no NPC, no bench).
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import { craftRecipeById, formatCraftCost } from "../data/craftBench";
import { JrpgPanel } from "./jrpgPanel";

export class CaveTorchPrompt {
  private panel: JrpgPanel;
  private open = false;
  private onGo: (() => void) | null = null;

  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "CAVE");
  }

  isOpen(): boolean {
    return this.open;
  }

  /** Show the prompt; `onGo` runs when the player chooses to head in. */
  show(onGo: () => void): void {
    this.onGo = onGo;
    this.open = true;
    this.panel.show();
    this.showAsk();
  }

  hide(): void {
    this.open = false;
    this.onGo = null;
    this.panel.hide();
  }

  destroy(): void {
    this.panel.destroy();
  }

  private cost(): string {
    const recipe = craftRecipeById("torch");
    return recipe ? formatCraftCost(recipe.cost) : "wood, scrap metal and ore";
  }

  private showAsk(): void {
    this.panel.body.setText(
      `It's pitch black down there. You need a torch to see.\nA torch takes ${this.cost()}.`,
    );
    this.panel.setTiles([
      { label: "› Make a torch", tone: "emphasize", run: () => this.makeTorch() },
      { label: "› Go in anyway", tone: "normal", run: () => this.go() },
      { label: "› Not now", tone: "exit", run: () => this.hide() },
    ]);
  }

  private makeTorch(): void {
    const result = GameState.craftFromPack("torch");
    if (result.ok) {
      this.panel.body.setText("Torch ready. It lights this Cave trip.");
      this.panel.setTiles([
        { label: "› Head in", tone: "emphasize", run: () => this.go() },
        { label: "› Not now", tone: "exit", run: () => this.hide() },
      ]);
      return;
    }
    this.panel.body.setText(
      `${result.message}\nGather wood at the Forest and scrap metal and ore in the Cave, then come back.`,
    );
    this.panel.setTiles([
      { label: "› Go in anyway", tone: "normal", run: () => this.go() },
      { label: "› Not now", tone: "exit", run: () => this.hide() },
    ]);
  }

  private go(): void {
    const cb = this.onGo;
    this.hide();
    cb?.();
  }
}
