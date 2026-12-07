/**
 * D6 — Wanted scrap board UI.
 * Same D1 Saloon Board chrome as Mae / Rust; pins soft Cave jobs.
 * No permanent world labels — this panel only opens on floating A.
 */

import Phaser from "phaser";
import { GameState } from "../GameState";
import {
  formatWantedDeliver,
  formatWantedReward,
  offeredWantedJobs,
  wantedJobById,
  type WantedJobDef,
} from "../data/wantedJobs";
import {
  BOARD_HEADER_H,
  Fonts,
  SCREEN_MARGIN,
  Theme,
  drawBoardChrome,
} from "./theme";

export type WantedBoardResult = "close" | "turned_in" | "accepted";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}

const MAX_CHOICES = 5;

export class WantedBoard {
  private root: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  private open = false;
  private onDone: ((result: WantedBoardResult) => void) | null = null;
  private lastResult: WantedBoardResult = "close";

  private readonly panelW: number;
  private readonly panelH: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly optionsTop: number;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const depth = 1100;
    this.panelW = Math.min(width - SCREEN_MARGIN * 2, 340);
    this.panelH = Math.min(400, height - 200);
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

    const panelHit = scene.add
      .rectangle(this.cx, this.cy, this.panelW, this.panelH, Theme.bg, 0.001)
      .setInteractive()
      .setScrollFactor(0);

    const title = scene.add
      .text(panelX + 14, panelY + 7, "WANTED", {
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

  show(onDone: (result: WantedBoardResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.root.setVisible(true);
    this.showHome();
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

  private showHome(): void {
    const active = wantedJobById(GameState.data.wanted.activeId);
    if (active) {
      this.showActive(active);
      return;
    }
    this.showOfferList();
  }

  private showOfferList(): void {
    const offers = offeredWantedJobs(GameState.data.wanted.turnIns);
    const tip = GameState.depthGoalText();
    const scrapTip = GameState.blueprintWantedTip();
    this.body.setText(
      `Job board: take a job, finish it in the Cave and get paid.\nThe Forest gives basic materials; the Cave gives what you need to rebuild.\n\n${tip}\n${scrapTip}`,
    );

    // Show every unlocked job (MAX_CHOICES=5 fits 4 offers + Walk away).
    // Do not hard-cap at 3 — that hid dustjaw_reach after turnIns >= 2.
    const opts: MenuOption[] = offers.map((job) => ({
      label: `› ${job.title}`,
      run: () => this.showJobDetail(job),
    }));
    opts.push({
      label: "› Walk away",
      run: () => this.finish("close"),
      muted: true,
    });
    this.setOptions(opts);
  }

  private showJobDetail(job: WantedJobDef): void {
    const need =
      job.kind === "deliver" && job.deliver
        ? `Bring: ${formatWantedDeliver(job.deliver)}`
        : `Reach: Cave Floor ${job.minDeepest ?? "?"}`;
    const pay = `Pays: ${formatWantedReward(job.reward)}`;
    this.body.setText(`${job.title}\n\n${job.blurb}\n\n${need}\n${pay}`);

    this.setOptions([
      {
        label: "› Take this job",
        run: () => {
          const ok = GameState.acceptWantedJob(job.id);
          if (!ok) {
            this.body.setText("You already have a job. Finish it first.");
            this.setOptions([
              {
                label: "› Back",
                run: () => this.showHome(),
              },
            ]);
            return;
          }
          this.lastResult = "accepted";
          this.showActive(job);
        },
        emphasize: true,
      },
      {
        label: "› See other jobs",
        run: () => this.showOfferList(),
      },
      {
        label: "› Walk away",
        run: () => this.finish(this.lastResult),
        muted: true,
      },
    ]);
  }

  private showActive(job: WantedJobDef): void {
    const ready = GameState.wantedJobReady();
    const status = GameState.wantedStatusLine();
    const need =
      job.kind === "deliver" && job.deliver
        ? `Bring: ${formatWantedDeliver(job.deliver)}`
        : `Reach: Cave Floor ${job.minDeepest ?? "?"}`;
    const pay = `Pays: ${formatWantedReward(job.reward)}`;

    this.body.setText(
      `Current job: ${job.title}\n\n${job.blurb}\n\n${need}\n${pay}\n\n${status}`,
    );

    const opts: MenuOption[] = [];
    if (ready) {
      opts.push({
        label: "› Hand in",
        emphasize: true,
        run: () => {
          const result = GameState.turnInWantedJob();
          if (!result.ok) {
            this.body.setText(result.message);
            this.setOptions([
              {
                label: "› Back",
                run: () => this.showHome(),
              },
            ]);
            return;
          }
          this.lastResult = "turned_in";
          this.body.setText(
            `Job complete.\n\nReward: ${formatWantedReward(result.reward)}\n\nMaterials from the Cave keep Dustwell going.`,
          );
          this.setOptions([
            {
              label: "› More jobs",
              run: () => this.showOfferList(),
            },
            {
              label: "› Walk away",
              run: () => this.finish("turned_in"),
              muted: true,
            },
          ]);
        },
      });
    }
    opts.push({
      label: "› Abandon job",
      run: () => {
        GameState.abandonWantedJob();
        this.showOfferList();
      },
    });
    opts.push({
      label: "› Walk away",
      run: () => this.finish(this.lastResult),
      muted: true,
    });
    this.setOptions(opts);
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

      if (opt.muted || opt.label.includes("Walk away")) {
        t.setStyle({
          backgroundColor: Theme.bgCss,
          color: Theme.inkMutedCss,
          strokeThickness: 0,
        });
      } else if (opt.emphasize) {
        t.setStyle({
          backgroundColor: Theme.accentCss,
          color: Theme.bgCss,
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

  private finish(result: WantedBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
