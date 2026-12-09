/**
 * D6 — Wanted scrap board UI.
 * Same D1 Saloon Board chrome as Mae / Rust; pins soft Cave jobs.
 * No permanent world labels — this panel only opens on floating A.
 */

import Phaser from "phaser";
import { JrpgPanel } from "./jrpgPanel";
import { GameState } from "../GameState";
import {
  formatWantedDeliver,
  formatWantedReward,
  offeredWantedJobs,
  wantedJobById,
  type WantedJobDef,
} from "../data/wantedJobs";

export type WantedBoardResult = "close" | "turned_in" | "accepted";

interface MenuOption {
  label: string;
  run: () => void;
  muted?: boolean;
  emphasize?: boolean;
}


export class WantedBoard {
  private panel: JrpgPanel;
  private body: Phaser.GameObjects.Text;
  private open = false;
  private onDone: ((result: WantedBoardResult) => void) | null = null;
  private lastResult: WantedBoardResult = "close";


  constructor(scene: Phaser.Scene) {
    this.panel = new JrpgPanel(scene, "WANTED");
    this.body = this.panel.body;
  }

  isOpen(): boolean {
    return this.open;
  }

  show(onDone: (result: WantedBoardResult) => void): void {
    this.onDone = onDone;
    this.open = true;
    this.lastResult = "close";
    this.panel.show();
    this.showHome();
  }

  hide(): void {
    this.open = false;
    this.onDone = null;
    this.clearOptions();
    this.panel.hide();
  }

  destroy(): void {
    this.panel.destroy();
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
      label: "› Goodbye",
      run: () => this.finish("close"),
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
        label: "› Goodbye",
        run: () => this.finish(this.lastResult),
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
              label: "› Goodbye",
              run: () => this.finish("turned_in"),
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
      label: "› Goodbye",
      run: () => this.finish(this.lastResult),
    });
    this.setOptions(opts);
  }

  private setOptions(options: MenuOption[]): void {
    this.panel.setTiles(
      options.map((opt) => ({
        label: opt.label,
        tone: opt.muted || opt.label.includes("Not enough materials")
          ? "muted"
          : opt.emphasize
            ? "emphasize"
            : opt.label.includes("Goodbye")
              ? "exit"
              : "normal",
        run: opt.run,
      })),
    );
  }

  private clearOptions(): void {
    this.panel.clearTiles();
  }

  private finish(result: WantedBoardResult): void {
    const cb = this.onDone;
    this.hide();
    cb?.(result);
  }
}
