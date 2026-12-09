/**
 * RPG-style talk with Foreman Mae (JRPG bottom window + choice tiles, see jrpgPanel.ts).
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
import { JrpgPanel, type JrpgTile, type TileTone } from "./jrpgPanel";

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
const MAX_CHOICES = 6;

function isExitChoice(label: string): boolean {
  return label.includes("Goodbye") || label.includes("Never mind");
}

function isAskElseChoice(label: string): boolean {
  return label === "› Back";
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

export class NpcDialogue {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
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


  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "MAE");
    this.body = this.panel.body;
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
    this.panel.show();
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
    this.panel.hide();
  }

  destroy(): void {
    this.panel.destroy();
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
        "Dustwell is just dirt and hope right now. Gather wood and scrap metal at the Forest gate, then come back and talk to me. We'll build a campfire so you have somewhere to rest.";
    } else if (state === "B") {
      body =
        "You've got enough materials for a campfire. Open the Build menu and place it somewhere central. Sleeping there heals you and lets you skip ahead to morning, evening or night.";
    } else {
      body =
        "Well, look who rode in. Dustwell won't rebuild itself. What do you need?";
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
      label: "› Save or load",
      run: () => this.showSaveMenu(),
    });
    opts.push({
      label: "› What should I build next?",
      run: () => this.showSuggestion(),
    });
    opts.push({
      label: "› Forest is empty?",
      run: () => this.showForestEmpty(),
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
    this.setOptions(capChoices(this.groupExtras(opts)));
  }

  /**
   * When the greeting has more rows than the Board holds, tuck the rarer
   * asks under "More…" instead of silently dropping them (they used to
   * disappear once Upgrade and Tear-down unlocked).
   */
  private groupExtras(opts: MenuOption[]): MenuOption[] {
    if (opts.length <= MAX_CHOICES) return opts;
    const isExtra = (l: string): boolean =>
      l.includes("Who might move in") ||
      l.includes("Upgrade a building") ||
      l.includes("Tear a building down") ||
      l.includes("How do I play") ||
      l.includes("Forest is empty") ||
      l.includes("Save or load");
    const extras = opts.filter((o) => isExtra(o.label));
    const core = opts.filter((o) => !isExtra(o.label));
    if (extras.length === 0) return opts;
    const exit = core.find((o) => isExitChoice(o.label));
    const main = core.filter((o) => o !== exit);
    const more: MenuOption = {
      label: "› More…",
      run: () => this.showMore(extras),
    };
    return exit ? [...main, more, exit] : [...main, more];
  }

  /** Phase 0 save safety: copy the town out, or paste one in. */
  private showSaveMenu(): void {
    this.body.setText(
      "Copy your town to keep it safe, or paste a saved town to load it.",
    );
    this.setOptions([
      {
        label: "› Copy save",
        run: () => {
          const text = GameState.exportSaveString();
          window.prompt("Copy this text and keep it somewhere safe:", text);
          this.body.setText("Saved. Keep that text somewhere safe.");
        },
      },
      {
        label: "› Paste save",
        run: () => {
          const text = window.prompt("Paste a saved town here:");
          if (!text || !text.trim()) return;
          try {
            GameState.importSaveString(text);
          } catch (err) {
            this.body.setText(
              err instanceof Error ? err.message : "That save did not load.",
            );
            return;
          }
          this.body.setText("Your saved town is loaded. Reloading Dustwell.");
          this.setOptions([]);
          window.setTimeout(() => window.location.reload(), 600);
        },
      },
      { label: "› Back", run: () => this.showGreeting() },
      { label: "› Goodbye", run: () => this.finish("close") },
    ]);
  }

  private showMore(extras: MenuOption[]): void {
    this.body.setText("What else do you need?");
    this.setOptions([
      ...extras,
      { label: "› Back", run: () => this.showGreeting() },
    ]);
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
        "There's nothing finished to tear down yet. Build something first.",
      );
      this.setOptions([
        {
          label: "› Back",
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
      "Which building should come down? You get back about half of its materials. The campfire can't be torn down.",
    );
    const opts: MenuOption[] = candidates.map((c) => ({
      label: `› ${c.label}`,
      muted: c.blocked,
      run: () => {
        if (c.blocked) {
          this.body.setText(
            `${c.blockReason ?? "We can't tear that down right now."}`,
          );
          this.setOptions([
            {
              label: "› Pick another",
              run: () => this.showDemolishList(),
            },
            {
              label: "› Back",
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
      label: "› Back",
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
      this.body.setText(`${result.error ?? "We can't tear that down."}`);
      this.setOptions([
        {
          label: "› Pick another",
          run: () => this.showDemolishList(),
        },
        {
          label: "› Back",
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
      result.toast ? `${result.toast}` : "Done. It's down.",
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
        label: "› Back",
        run: () => this.showGreeting(),
      },
      {
        label: "› Goodbye",
        run: () => this.finish("close"),
      },
    ]);
  }

  /** Forest picked clean: plants regrow, so there is always something to do. */
  private showForestEmpty(): void {
    this.body.setText(
      "Nothing left to pick up? The forest grows back. Plants return after a few day cycles, so the picking is never really gone. Build something in the meantime, or try the Cave for ore.",
    );
    this.setOptions([
      { label: "› Back", run: () => this.showGreeting() },
      { label: "› Goodbye", run: () => this.finish("close") },
    ]);
  }

  private showHowToPlay(): void {
    const tip = this.advice?.howToPlay ?? "";
    const forage = this.advice?.forageNudge;
    const craftWant = GameState.craftWantNailNudge();
    const lines = [
      `${tip}`,
      forage ? `\n\n${forage}` : "",
      craftWant ? `\n\n${craftWant}` : "",
    ];
    this.body.setText(lines.join(""));
    this.setOptions([
      {
        label: "› Open the Build menu",
        run: () => this.finish("build"),
        emphasize: this.greetingState() === "B",
      },
      {
        label: "› Back",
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
    const help = this.advice?.helpHint;
    const lines = [
      `${suggest}`,
      help ? `\n\n${help}` : "",
      forage ? `\n\n${forage}` : "",
      craftWant ? `\n\n${craftWant}` : "",
    ];
    this.body.setText(lines.join(""));
    const opts: MenuOption[] = [];
    opts.push(
      {
        label: "› Open the Build menu",
        run: () => this.finish("build"),
        emphasize: this.greetingState() === "B",
      },
      {
        label: "› Back",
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
        label: "› Back",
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
              this.body.setText(`${err}`);
              this.setOptions([
                {
                  label: "› Back to the upgrade list",
                  run: () => this.showUpgradeBoard(page.pageIndex),
                },
                {
                  label: "› Back",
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
        label: "› Back",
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
    const tiles: JrpgTile[] = options.map((opt) => ({
      label: opt.label,
      tone: this.toTone(opt),
      run: opt.run,
    }));
    this.panel.setTiles(tiles);
  }

  private clearOptions(): void {
    this.panel.clearTiles();
  }

  private toTone(opt: MenuOption): TileTone {
    if (opt.emphasize || opt.label.includes("Build menu")) {
      return opt.muted ? "muted" : "emphasize";
    }
    if (opt.muted) return "muted";
    if (opt.label.includes("Who might move in")) return "accent";
    if (isExitChoice(opt.label)) return "exit";
    return "normal";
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
